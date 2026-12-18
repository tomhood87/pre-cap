import "server-only";

import { logtoEndpoint } from "./logto";
// Properties.
//
export type OrgRoleName = "admin" | "member";

export type LogtoOrganization = {
  id: string;
  name: string;
  organizationRoles: Array<{ id: string; name: string }>;
};

export type LogtoMember = {
  id: string;
  name: string | null;
  username: string | null;
  primaryEmail: string | null;
  organizationRoles: Array<{ id: string; name: string }>;
};

export type LogtoInvitation = {
  id: string;
  invitee: string;
  organizationId: string;
  status: "Pending" | "Accepted" | "Expired" | "Revoked";
  expiresAt: number;
  organizationRoles: Array<{ id: string; name: string }>;
};
// Main variables.
//
// Logto Cloud's Management API for the tenant, e.g. https://09bzwz.logto.app/api.
const apiBase = () => `${logtoEndpoint()}api`;
// Not secret: the "Precap Platform M2M" app in the Mr Zen dev tenant.
const M2M_APP_ID = () => process.env.LOGTO_M2M_APP_ID?.trim() || "tj3x0zj9wmgy8znxhudnz";
let token: { value: string; expires: number } | null = null;
let roleIds: Map<string, string> | null = null;
// Functions.
//
export const isManagementConfigured = function isManagementConfigured(): boolean {
  return Boolean(process.env.LOGTO_M2M_APP_SECRET?.trim());
};

/** A Management API token from the "Precap Platform M2M" app, cached until shortly before it expires. */
const accessToken = async function accessToken(): Promise<string> {
  if (token && token.expires > Date.now() + 60_000) {
    return token.value;
  }

  const id = M2M_APP_ID();
  const secret = process.env.LOGTO_M2M_APP_SECRET?.trim() ?? "";
  const res = await fetch(`${logtoEndpoint()}oidc/token`, {
    method: "POST",
    headers: {
      Authorization: `Basic ${Buffer.from(`${id}:${secret}`).toString("base64")}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: new URLSearchParams({ grant_type: "client_credentials", resource: apiBase(), scope: "all" }),
    cache: "no-store",
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) {
    throw new Error(`Logto token request failed: HTTP ${res.status}`);
  }

  const json = (await res.json()) as { access_token: string; expires_in: number };
  token = { value: json.access_token, expires: Date.now() + json.expires_in * 1000 };
  return token.value;
};

const api = async function api<T>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  const res = await fetch(`${apiBase()}${path}`, {
    method: init.method ?? "GET",
    headers: { Authorization: `Bearer ${await accessToken()}`, "Content-Type": "application/json" },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
    cache: "no-store",
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    throw new Error(`Logto ${init.method ?? "GET"} ${path} failed: HTTP ${res.status} ${detail.slice(0, 200)}`);
  }
  return (res.status === 204 ? undefined : await res.json()) as T;
};

const roleId = async function roleId(name: OrgRoleName): Promise<string> {
  if (!roleIds) {
    const roles = await api<Array<{ id: string; name: string }>>("/organization-roles?page_size=100");
    roleIds = new Map(roles.map((role) => [role.name, role.id]));
  }

  const id = roleIds.get(name);
  if (!id) {
    roleIds = null;
    throw new Error(`Logto organisation role "${name}" is missing`);
  }
  return id;
};

/** The user's organisations with their roles: always current, unlike the ID token's claims. */
export const listUserOrganizations = function listUserOrganizations(userId: string): Promise<LogtoOrganization[]> {
  return api(`/users/${encodeURIComponent(userId)}/organizations`);
};

export const createOrganization = async function createOrganization(name: string, ownerId: string): Promise<string> {
  const org = await api<{ id: string }>("/organizations", { method: "POST", body: { name, description: "Precap" } });
  await api(`/organizations/${org.id}/users`, { method: "POST", body: { userIds: [ownerId] } });
  await setMemberRole(org.id, ownerId, "admin");
  return org.id;
};

export const listMembers = function listMembers(organizationId: string): Promise<LogtoMember[]> {
  return api(`/organizations/${encodeURIComponent(organizationId)}/users?page_size=100`);
};

export const setMemberRole = async function setMemberRole(organizationId: string, userId: string, role: OrgRoleName): Promise<void> {
  await api(`/organizations/${encodeURIComponent(organizationId)}/users/${encodeURIComponent(userId)}/roles`, {
    method: "PUT",
    body: { organizationRoleNames: [role] },
  });
};

export const removeMember = async function removeMember(organizationId: string, userId: string): Promise<void> {
  await api(`/organizations/${encodeURIComponent(organizationId)}/users/${encodeURIComponent(userId)}`, { method: "DELETE" });
};

/** An invitation without Logto's email (no connector needed): the admin shares the accept link. */
export const createInvitation = async function createInvitation(
  organizationId: string,
  inviterId: string,
  email: string,
  role: OrgRoleName,
): Promise<string> {
  const invitation = await api<{ id: string }>("/organization-invitations", {
    method: "POST",
    body: {
      inviterId,
      invitee: email,
      organizationId,
      expiresAt: Date.now() + 7 * 24 * 60 * 60 * 1000,
      organizationRoleIds: [await roleId(role)],
      messagePayload: false,
    },
  });
  return invitation.id;
};

export const listInvitations = function listInvitations(organizationId: string): Promise<LogtoInvitation[]> {
  return api(`/organization-invitations?organizationId=${encodeURIComponent(organizationId)}`);
};

export const getInvitation = function getInvitation(id: string): Promise<LogtoInvitation> {
  return api(`/organization-invitations/${encodeURIComponent(id)}`);
};

export const setInvitationStatus = async function setInvitationStatus(
  id: string,
  status: "Accepted" | "Revoked",
  acceptedUserId?: string,
): Promise<void> {
  await api(`/organization-invitations/${encodeURIComponent(id)}/status`, {
    method: "PUT",
    body: acceptedUserId ? { status, acceptedUserId } : { status },
  });
};

export const getOrganization = function getOrganization(id: string): Promise<{ id: string; name: string }> {
  return api(`/organizations/${encodeURIComponent(id)}`);
};

export const isOpenInvitation = function isOpenInvitation(invitation: LogtoInvitation | null | undefined): invitation is LogtoInvitation {
  return Boolean(invitation && invitation.status === "Pending" && invitation.expiresAt > Date.now());
};
