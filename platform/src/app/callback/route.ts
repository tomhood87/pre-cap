import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { handleSignIn } from "@logto/next/server-actions";
import { logtoConfig } from "@/lib/auth/logto";
import { RETURN_COOKIE, isReturnPath } from "@/lib/auth/returnTo";
// Types.
//
import type { NextRequest } from "next/server";
// Functions.
//
/** Logto redirects here after sign-in; back to /admin, or to the invitation
 * the visitor was accepting. */
export async function GET(request: NextRequest) {
  await handleSignIn(logtoConfig(), request.nextUrl.searchParams);

  const store = await cookies();
  const returnTo = store.get(RETURN_COOKIE)?.value ?? "";
  store.delete(RETURN_COOKIE);
  redirect(isReturnPath(returnTo) ? returnTo : "/admin");
}
