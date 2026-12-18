import { UserScope } from "@logto/next";
import { appUrl } from "@/lib/appUrl";
// Types.
//
import type { LogtoNextConfig } from "@logto/next";
// Main variables.
//
// Not secret: the Mr Zen dev tenant and the "Precap Admin" app. Override per
// environment when moving to a production tenant.
const ENDPOINT = (process.env.LOGTO_ENDPOINT?.trim() || "https://09bzwz.logto.app/").replace(/\/?$/, "/");
const APP_ID = process.env.LOGTO_APP_ID?.trim() || "zf5ze1onay7ky6ayrjb2x";
// Functions.
//
export const isLogtoConfigured = function isLogtoConfigured(): boolean {
  return Boolean(process.env.LOGTO_APP_SECRET?.trim() && process.env.LOGTO_COOKIE_SECRET?.trim());
};

export const logtoEndpoint = function logtoEndpoint(): string {
  return ENDPOINT;
};

export const logtoConfig = function logtoConfig(): LogtoNextConfig {
  return {
    endpoint: ENDPOINT,
    appId: APP_ID,
    appSecret: process.env.LOGTO_APP_SECRET?.trim() ?? "",
    baseUrl: appUrl(),
    cookieSecret: process.env.LOGTO_COOKIE_SECRET?.trim() ?? "",
    cookieSecure: appUrl().startsWith("https://"),
    scopes: [UserScope.Email, UserScope.Profile, UserScope.Organizations, UserScope.OrganizationRoles],
  };
};
