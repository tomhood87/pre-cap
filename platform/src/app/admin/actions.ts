"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { signIn, signOut } from "@logto/next/server-actions";
import { logtoConfig } from "@/lib/auth/logto";
import { RETURN_COOKIE, isReturnPath } from "@/lib/auth/returnTo";
import {
  createInvitation,
  createOrganization,
  getInvitation,
  isOpenInvitation,
  removeMember,
  setInvitationStatus,
  setMemberRole,
} from "@/lib/auth/management";
import { requireMembership, requireUser } from "@/lib/auth/session";
import { appUrl } from "@/lib/appUrl";
import { getCatalogue } from "@/lib/catalogue";
import {
  StaleSiteError,
  createSite,
  deleteSite,
  ensureOrganization,
  getOrganizationSite,
  rotateServerKey,
  snapshotSlugs,
  updateSite,
} from "@/lib/sites";
import { THEME_TOKENS } from "@/lib/tenants/types";
import { toOrigin } from "@/lib/tenants/store";
import { isTourSlug, loadTour } from "@/lib/tours";
// Types.
//
import type { OrgRoleName } from "@/lib/auth/management";
import type { SiteSettings, ThemeToken } from "@/lib/tenants/types";
// Properties.
//
import type { ActionState } from "./state";
// Main variables.
//
const EMAIL = /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,}$/;
// Functions.
//
const text = function text(form: FormData, key: string, max = 300): string {
  const value = form.get(key);
  return typeof value === "string" ? value.trim().slice(0, max) : "";
};

const lines = function lines(form: FormData, key: string): string[] {
  return text(form, key, 4000)
    .split(/[\n,]+/)
    .map((line) => line.trim())
    .filter(Boolean);
};

const number = function number(form: FormData, key: string, fallback: number, max: number): number {
  const value = Number(text(form, key));
  return Number.isFinite(value) && value >= 0 ? Math.min(Math.round(value), max) : fallback;
};

const isRole = function isRole(value: string): value is OrgRoleName {
  return value === "admin" || value === "member";
};

// Sign-in.
//
/** `returnTo` lets an invitation link come back to itself after sign-in. */
export async function signInAction(form: FormData) {
  const returnTo = text(form, "returnTo");
  if (isReturnPath(returnTo)) {
    (await cookies()).set(RETURN_COOKIE, returnTo, { httpOnly: true, sameSite: "lax", secure: appUrl().startsWith("https://"), maxAge: 600, path: "/" });
  }
  await signIn(logtoConfig(), { redirectUri: `${appUrl()}/callback` });
}

export async function signOutAction() {
  // Must match a post sign-out redirect URI registered in Logto: the bare app URL.
  await signOut(logtoConfig(), appUrl());
}

// Organisations.
//
export async function createOrganizationAction(_state: ActionState, form: FormData): Promise<ActionState> {
  const user = await requireUser();
  const name = text(form, "name", 80);
  if (name.length < 2) {
    return { ok: false, message: "Give the organisation a name." };
  }

  const id = await createOrganization(name, user.id);
  await ensureOrganization(id, name);
  redirect(`/admin/${id}`);
}

// Sites.
//
export async function createSiteAction(_state: ActionState, form: FormData): Promise<ActionState> {
  const organizationId = text(form, "organizationId");
  const { organization } = await requireMembership(organizationId, { admin: true });
  const name = text(form, "name", 80);
  if (name.length < 2) {
    return { ok: false, message: "Give the site a name." };
  }

  await ensureOrganization(organization.id, organization.name);
  const siteId = await createSite(organization.id, name);
  redirect(`/admin/${organization.id}/sites/${siteId}`);
}

export async function updateSiteAction(_state: ActionState, form: FormData): Promise<ActionState> {
  const organizationId = text(form, "organizationId");
  const siteId = text(form, "siteId");
  await requireMembership(organizationId, { admin: true });
  const site = await getOrganizationSite(organizationId, siteId);
  if (!site) {
    return { ok: false, message: "That site no longer exists." };
  }

  const origins = lines(form, "origins").map(toOrigin);
  if (origins.some((origin) => !origin)) {
    return { ok: false, message: "Each allowed origin must be a full URL, like https://www.example.com." };
  }

  const graphqlEndpoint = text(form, "graphqlEndpoint", 300);
  if (graphqlEndpoint && !/^https:\/\/[^\s]+\/graphql\/?$/.test(graphqlEndpoint)) {
    return { ok: false, message: "The Tour Manager endpoint should be an https URL ending /graphql." };
  }

  const pathTemplate = text(form, "pathTemplate", 200) || "/holidays/{slug}";
  if (!pathTemplate.startsWith("/") || !pathTemplate.includes("{slug}")) {
    return { ok: false, message: "The tour page path must start with / and contain {slug}." };
  }

  const tokens: Partial<Record<ThemeToken, string>> = {};
  for (const token of THEME_TOKENS) {
    const value = text(form, `theme_${token}`, 120);
    if (value) {
      tokens[token] = value;
    }
  }

  const catalogueKind = text(form, "catalogueKind");
  const feedUrl = text(form, "feedUrl", 500);
  const algoliaAppId = text(form, "algoliaAppId", 40);
  const algoliaIndex = text(form, "algoliaIndex", 120);
  if (catalogueKind === "feed" && !/^https:\/\/\S+$/.test(feedUrl)) {
    return { ok: false, message: "The tour feed URL must start with https://." };
  }
  if (catalogueKind === "algolia" && (!/^[A-Z0-9]{6,20}$/i.test(algoliaAppId) || !/^[\w.-]{1,120}$/.test(algoliaIndex))) {
    return { ok: false, message: "Enter the Algolia application id and index name." };
  }
  const reviewsUrl = text(form, "reviewsUrl", 500);
  if (reviewsUrl && (!/^https?:\/\/\S+$/.test(reviewsUrl) || !reviewsUrl.includes("{slug}"))) {
    return { ok: false, message: "The reviews URL must be a full URL containing {slug}." };
  }

  const leadsKind = text(form, "leadsKind");
  const basinFormId = text(form, "basinFormId", 80);
  const webhookUrl = text(form, "webhookUrl", 500);
  if (webhookUrl && !/^https:\/\/[^\s]+$/.test(webhookUrl)) {
    return { ok: false, message: "The webhook URL must start with https://." };
  }

  const settings: SiteSettings = {
    origins: [...new Set(origins)],
    source: graphqlEndpoint ? { kind: "tour-manager", graphqlEndpoint } : { kind: "none" },
    catalogue:
      catalogueKind === "feed"
        ? { kind: "feed", url: feedUrl }
        : catalogueKind === "algolia"
          ? { kind: "algolia", appId: algoliaAppId, indexName: algoliaIndex }
          : { kind: "none" },
    reviewsUrl: reviewsUrl || undefined,
    pathTemplate,
    contact: { phone: text(form, "phone", 40), email: text(form, "email", 120) },
    social: lines(form, "social").filter((url) => /^https:\/\//.test(url)).slice(0, 8),
    theme: { tokens, fontsUrl: text(form, "fontsUrl", 300) || undefined },
    labels: { title: text(form, "labelTitle", 40) || undefined, subtitle: text(form, "labelSubtitle", 60) || undefined, tip: text(form, "labelTip", 120) || undefined },
    chat: {
      enabled: form.get("chatEnabled") === "on",
      model: text(form, "chatModel", 60) || undefined,
      dailyPerVisitor: number(form, "dailyPerVisitor", 60, 500),
      monthlyBudget: number(form, "monthlyBudget", 1000, 1_000_000),
    },
    leads:
      leadsKind === "basin" && basinFormId
        ? { kind: "basin", formId: basinFormId }
        : leadsKind === "webhook"
          ? { kind: "webhook" }
          : { kind: "none" },
    booking: { sectionId: text(form, "sectionId", 80) || undefined },
  };

  // Secret fields are blank in the form; only a typed value (or "clear") changes one.
  const secret = (key: string) => (form.get(`clear_${key}`) === "on" ? "" : text(form, key, 500) || undefined);
  try {
    await updateSite(organizationId, siteId, {
      version: text(form, "version", 40) || undefined,
      name: text(form, "name", 80) || site.name,
      settings,
    secrets: {
      tourManagerApiKey: secret("tourManagerApiKey"),
      algoliaSearchKey: secret("algoliaSearchKey"),
      webhookUrl: secret("webhookUrl"),
      webhookSecret: secret("webhookSecret"),
      },
    });
  } catch (error) {
    if (error instanceof StaleSiteError) {
      return { ok: false, message: "These settings were changed since this page loaded. Reload the page, then make your changes again." };
    }
    throw error;
  }
  revalidatePath(`/admin/${organizationId}/sites/${siteId}`);
  return { ok: true, message: "Saved." };
}

export async function deleteSiteAction(form: FormData) {
  const organizationId = text(form, "organizationId");
  await requireMembership(organizationId, { admin: true });
  await deleteSite(organizationId, text(form, "siteId"));
  redirect(`/admin/${organizationId}`);
}

export async function rotateServerKeyAction(_state: ActionState, form: FormData): Promise<ActionState> {
  const organizationId = text(form, "organizationId");
  await requireMembership(organizationId, { admin: true });
  const key = await rotateServerKey(organizationId, text(form, "siteId"));
  return { ok: true, message: "Copy this key now: it won't be shown again.", value: key };
}

/** Fetches one tour from the source now, to check the connection and store its snapshot. */
export async function refreshTourAction(_state: ActionState, form: FormData): Promise<ActionState> {
  const organizationId = text(form, "organizationId");
  await requireMembership(organizationId, { admin: true });
  const site = await getOrganizationSite(organizationId, text(form, "siteId"));
  const slug = text(form, "slug", 150).toLowerCase();
  if (!site || !isTourSlug(slug)) {
    return { ok: false, message: "Enter a tour slug, like peru-in-depth." };
  }

  const result = await loadTour(site, slug, { force: true });
  revalidatePath(`/admin/${organizationId}/sites/${site.id}`);
  if (!result.ok) {
    return { ok: false, message: result.error };
  }
  if (result.stale) {
    return { ok: false, message: "The source didn't answer; the last stored snapshot is still being served." };
  }
  return {
    ok: true,
    message: result.ready
      ? `Loaded "${result.tour.name}": ${result.tour.itinerary.length} days, ${result.tour.departures.length} departures.`
      : `Loaded "${result.tour.name}", but it has too little itinerary, photos or departures for a story, so no button will show.`,
  };
}

export async function refreshCatalogueAction(_state: ActionState, form: FormData): Promise<ActionState> {
  const organizationId = text(form, "organizationId");
  await requireMembership(organizationId, { admin: true });
  const site = await getOrganizationSite(organizationId, text(form, "siteId"));
  if (!site) {
    return { ok: false, message: "That site no longer exists." };
  }

  const catalogue = await getCatalogue(site, { refresh: true });
  revalidatePath(`/admin/${organizationId}/sites/${site.id}`);
  return catalogue.lastError
    ? { ok: false, message: `Couldn't read the tour list: ${catalogue.lastError}` }
    : { ok: true, message: `Found ${catalogue.entries.length} tours.` };
}

/** Builds snapshots for up to ten listed tours that don't have one yet. */
export async function buildMissingSnapshotsAction(_state: ActionState, form: FormData): Promise<ActionState> {
  const organizationId = text(form, "organizationId");
  await requireMembership(organizationId, { admin: true });
  const site = await getOrganizationSite(organizationId, text(form, "siteId"));
  if (!site) {
    return { ok: false, message: "That site no longer exists." };
  }

  const [{ entries }, slugs] = await Promise.all([getCatalogue(site), snapshotSlugs(site.id)]);
  const have = new Set(slugs);
  const todo = entries.filter((entry) => !have.has(entry.slug)).slice(0, 10);
  let built = 0;
  let failed = 0;
  for (const entry of todo) {
    const result = await loadTour(site, entry.slug, { force: true });
    if (result.ok && !result.stale) {
      built += 1;
    } else {
      failed += 1;
    }
  }

  revalidatePath(`/admin/${organizationId}/sites/${site.id}`);
  const left = entries.filter((entry) => !have.has(entry.slug)).length - built;
  return todo.length
    ? { ok: failed === 0, message: `Built ${built}${failed ? `, ${failed} failed` : ""}. ${Math.max(0, left - failed)} still to build.` }
    : { ok: true, message: "Every listed tour has a snapshot." };
}

// Members.
//
export async function inviteAction(_state: ActionState, form: FormData): Promise<ActionState> {
  const organizationId = text(form, "organizationId");
  const { user } = await requireMembership(organizationId, { admin: true });
  const email = text(form, "email", 254).toLowerCase();
  const role = text(form, "role");
  if (!EMAIL.test(email) || !isRole(role)) {
    return { ok: false, message: "Enter an email address and choose a role." };
  }

  const id = await createInvitation(organizationId, user.id, email, role);
  return { ok: true, message: `Send ${email} this link. It works for 7 days, once they sign in with that email.`, value: `${appUrl()}/admin/invite/${id}` };
}

export async function revokeInvitationAction(form: FormData) {
  const organizationId = text(form, "organizationId");
  await requireMembership(organizationId, { admin: true });
  const invitation = await getInvitation(text(form, "invitationId"));
  if (invitation.organizationId === organizationId && invitation.status === "Pending") {
    await setInvitationStatus(invitation.id, "Revoked");
  }
  redirect(`/admin/${organizationId}`);
}

export async function changeRoleAction(form: FormData) {
  const organizationId = text(form, "organizationId");
  const { user } = await requireMembership(organizationId, { admin: true });
  const memberId = text(form, "userId");
  const role = text(form, "role");
  // Admins can't demote themselves, so an organisation always keeps one.
  if (isRole(role) && memberId !== user.id) {
    await setMemberRole(organizationId, memberId, role);
  }
  redirect(`/admin/${organizationId}`);
}

export async function removeMemberAction(form: FormData) {
  const organizationId = text(form, "organizationId");
  const { user } = await requireMembership(organizationId, { admin: true });
  const memberId = text(form, "userId");
  if (memberId && memberId !== user.id) {
    await removeMember(organizationId, memberId);
  }
  redirect(`/admin/${organizationId}`);
}

export async function acceptInvitationAction(_state: ActionState, form: FormData): Promise<ActionState> {
  const user = await requireUser();
  const invitation = await getInvitation(text(form, "invitationId")).catch(() => null);
  if (!isOpenInvitation(invitation)) {
    return { ok: false, message: "This invitation has expired or was already used." };
  }
  if (!user.email || user.email.toLowerCase() !== invitation.invitee.toLowerCase()) {
    return { ok: false, message: `This invitation is for ${invitation.invitee}. Sign in with that email to accept it.` };
  }

  await setInvitationStatus(invitation.id, "Accepted", user.id);
  redirect(`/admin/${invitation.organizationId}`);
}
