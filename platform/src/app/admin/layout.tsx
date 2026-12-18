import "./admin.css";
import { signOutAction } from "./actions";
import { Shell } from "@/app/ui/Shell";
import { getUser } from "@/lib/auth/session";
// Types.
//
import type { Metadata } from "next";
import type { ReactNode } from "react";
// Main variables.
//
export const metadata: Metadata = { title: "Precap admin" };
// Functions.
//
export default async function AdminLayout({ children }: { children: ReactNode }) {
  const user = await getUser();

  return (
    <Shell
      nav={
        user ? (
          <>
            <span>{user.email ?? user.name ?? "Signed in"}</span>
            <form action={signOutAction}>
              <button type="submit" className="btn btn--ghost">
                Sign out
              </button>
            </form>
          </>
        ) : null
      }
    >
      {children}
    </Shell>
  );
}
