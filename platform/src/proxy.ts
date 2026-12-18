import { NextResponse } from "next/server";
import { getTenant, toOrigin } from "@/lib/tenants/store";
// Types.
//
import type { NextRequest } from "next/server";
// Functions.
//
/** Only a tenant's own sites may frame its explorer. */
export async function proxy(request: NextRequest) {
  // Precap pages (/p/…) and shared trips (/t/…) are ours alone; the embed (/embed/…) frames on the site's origins.
  if (request.nextUrl.pathname.startsWith("/p/") || request.nextUrl.pathname.startsWith("/t/")) {
    const response = NextResponse.next();
    response.headers.set("Content-Security-Policy", "frame-ancestors 'self'");
    return response;
  }

  const [, , tenantId] = request.nextUrl.pathname.split("/");
  const tenant = tenantId ? await getTenant(tenantId) : null;
  const ancestors = (tenant?.origins ?? []).map(toOrigin).filter(Boolean);

  const response = NextResponse.next();
  response.headers.set("Content-Security-Policy", `frame-ancestors 'self' ${ancestors.join(" ")}`.trim());
  response.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  return response;
}

export const config = {
  matcher: ["/embed/:path*", "/p/:path*", "/t/:path*"],
};
