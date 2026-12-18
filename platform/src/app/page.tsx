import "./admin/admin.css";
import Link from "next/link";
import { redirect } from "next/navigation";
import { signInAction } from "./admin/actions";
import { Shell } from "./ui/Shell";
import { isLogtoConfigured } from "@/lib/auth/logto";
import { getUser } from "@/lib/auth/session";
// Main variables.
//
export const dynamic = "force-dynamic";
const STEPS = [
  ["Step 1", "Add your website", "Each website gets its own snippet and settings."],
  ["Step 2", "Connect your tours", "Point it at Tour Manager. Tours are kept fresh and keep working if it's down."],
  ["Step 3", "Paste one tag", "The Get inspired button appears on every tour with enough to tell."],
] as const;
// Functions.
//
/** The front door: signed-in people go to their organisation; everyone else can sign in. */
export default async function Home() {
  if (await getUser()) {
    redirect("/admin");
  }

  return (
    <Shell
      nav={<Link href="/demo">See the demo</Link>}
      hero={
        <section className="hero">
          <div className="hero__inner">
            <span className="eyebrow">For tour operators</span>
            <h1>
              Every tour, <em>told as a story.</em>
            </h1>
            <p>
              Precap turns each itinerary into a personal, day-by-day story visitors explore, price up and share. Sign in to
              manage your websites, snippets and team.
            </p>
            <div className="row">
              {isLogtoConfigured() ? (
                <form action={signInAction}>
                  <button type="submit" className="btn">
                    Sign in
                  </button>
                </form>
              ) : (
                <p>Sign-in isn&apos;t set up on this deployment yet.</p>
              )}
              <Link href="/demo" className="btn btn--ghost">
                Play the demo tour
              </Link>
            </div>
          </div>
        </section>
      }
    >
      <div className="steps">
        {STEPS.map(([eyebrow, title, text]) => (
          <section className="panel" key={title}>
            <span className="eyebrow">{eyebrow}</span>
            <h2>{title}</h2>
            <p className="hint">{text}</p>
          </section>
        ))}
      </div>
      <p className="hint" style={{ marginTop: 24 }}>
        New here? Sign in and choose &ldquo;Create account&rdquo;. Invited by a colleague? Open the link from your invitation.
      </p>
    </Shell>
  );
}
