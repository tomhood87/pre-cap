import "./admin/admin.css";
import Link from "next/link";
import { redirect } from "next/navigation";
import { signInAction } from "./admin/actions";
import { isLogtoConfigured } from "@/lib/auth/logto";
import { getUser } from "@/lib/auth/session";
// Main variables.
//
export const dynamic = "force-dynamic";
// Functions.
//
/** The front door: signed-in people go to their organisation; everyone else can sign in. */
export default async function Home() {
  if (await getUser()) {
    redirect("/admin");
  }

  return (
    <div className="admin-page">
      <div className="admin">
        <header className="admin-bar">
          <Link href="/">Precap</Link>
          <Link href="/demo" className="meta">
            See the demo
          </Link>
        </header>
        <main>
          <section className="panel" style={{ maxWidth: 560, margin: "48px auto 0" }}>
            <h1>Your tours, told as stories</h1>
            <p className="lede">
              Precap turns each tour&apos;s itinerary into a personal, day-by-day story your visitors can explore, price up and share.
              Sign in to manage your websites, snippets and team.
            </p>
            {isLogtoConfigured() ? (
              <form action={signInAction}>
                <button type="submit" className="btn">
                  Sign in
                </button>
              </form>
            ) : (
              <p className="hint">Sign-in isn&apos;t set up on this deployment yet.</p>
            )}
            <p className="hint" style={{ marginTop: 16 }}>
              New here? Sign in and choose &ldquo;Create account&rdquo;. Invited by a colleague? Open the link from your invitation.
            </p>
          </section>
        </main>
      </div>
    </div>
  );
}
