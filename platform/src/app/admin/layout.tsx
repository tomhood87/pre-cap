import "./admin.css";
import Link from "next/link";
import { signOutAction } from "./actions";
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
    <div className="admin-page">
    <div className="admin">
      <header className="admin-bar">
        <Link href="/admin">Precap</Link>
        {user ? (
          <div className="admin-bar__user">
            <span>{user.email ?? user.name ?? "Signed in"}</span>
            <form action={signOutAction}>
              <button type="submit" className="btn btn--ghost">
                Sign out
              </button>
            </form>
          </div>
        ) : null}
      </header>
      <main>{children}</main>
    </div>
    </div>
  );
}
