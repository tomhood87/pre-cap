/** This deployment's public origin: `PRECAP_APP_URL` when set (the custom
 * domain), else Vercel's production or deployment URL, else local dev. */
export const appUrl = function appUrl(): string {
  const configured = process.env.PRECAP_APP_URL?.trim().replace(/\/+$/, "");
  if (configured) {
    return configured;
  }

  const vercel =
    process.env.VERCEL_ENV === "production" ? process.env.VERCEL_PROJECT_PRODUCTION_URL : process.env.VERCEL_URL;
  return vercel ? `https://${vercel}` : "http://localhost:3100";
};
