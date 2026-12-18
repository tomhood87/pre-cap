import "server-only";

import { cache } from "react";
import { notFound, redirect } from "next/navigation";
import { getLogtoContext } from "@logto/next/server-actions";
import { isLogtoConfigured, logtoConfig } from "./logto";
import { isManagementConfigured, listUserOrganizations } from "./management";
// Types.
//
import type { LogtoOrganization, OrgRoleName } from "./management";
// Properties.
//
export type AdminUser = { id: string; email: string | null; name: string | null };

export type Membership = { organization: LogtoOrganization; role: OrgRoleName; isAdmin: boolean };
// Functions.
//
/** The signed-in user, or null. Memoised per request. */
export const getUser = cache(async function getUser(): Promise<AdminUser | null> {
  if (!isLogtoConfigured()) {
    return null;
  }

  const { isAuthenticated, claims } = await getLogtoContext(logtoConfig());
  if (!isAuthenticated || !claims?.sub) {
    return null;
  }
  return {
    id: claims.sub,
    email: typeof claims.email === "string" ? claims.email : null,
    name: typeof claims.name === "string" ? claims.name : typeof claims.username === "string" ? claims.username : null,
  };
});

export const requireUser = async function requireUser(): Promise<AdminUser> {
  const user = await getUser();
  if (!user) {
    redirect("/admin");
  }
  return user;
};

/** The user's organisations, from the Management API (current, not the token's snapshot). */
export const getOrganizations = cache(async function getOrganizations(userId: string): Promise<LogtoOrganization[]> {
  return isManagementConfigured() ? listUserOrganizations(userId) : [];
});

/** The user's membership of an organisation; 404 for anyone else, so ids can't be probed. */
export const requireMembership = async function requireMembership(
  organizationId: string,
  { admin = false }: { admin?: boolean } = {},
): Promise<{ user: AdminUser } & Membership> {
  const user = await requireUser();
  const organization = (await getOrganizations(user.id)).find((org) => org.id === organizationId);
  if (!organization) {
    notFound();
  }

  const isAdmin = organization.organizationRoles.some((role) => role.name === "admin");
  if (admin && !isAdmin) {
    notFound();
  }
  return { user, organization, role: isAdmin ? "admin" : "member", isAdmin };
};
