import Link from "next/link";
import { redirect } from "next/navigation";
import { signInAction } from "./actions";
import { CreateOrganizationForm } from "./forms";
import { isLogtoConfigured } from "@/lib/auth/logto";
import { isManagementConfigured } from "@/lib/auth/management";
import { getOrganizations, getUser } from "@/lib/auth/session";
// Main variables.
//
export const dynamic = "force-dynamic";
// Functions.
//
export default async function AdminHome() {
  if (!isLogtoConfigured() || !isManagementConfigured()) {
    return (
      <section className="panel">
        <h1>Sign-in isn&apos;t set up yet</h1>
        <p className="lede">
          Set <code>LOGTO_APP_SECRET</code>, <code>LOGTO_COOKIE_SECRET</code> and <code>LOGTO_M2M_APP_SECRET</code>, then reload.
          See <code>platform/.env.example</code>.
        </p>
      </section>
    );
  }

  const user = await getUser();
  if (!user) {
    return (
      <section className="panel">
        <h1>Precap for your websites</h1>
        <p className="lede">Sign in to manage your organisation&apos;s websites, snippets and settings.</p>
        <form action={signInAction}>
          <button type="submit" className="btn">
            Sign in
          </button>
        </form>
      </section>
    );
  }

  const organizations = await getOrganizations(user.id);
  if (organizations.length === 1) {
    redirect(`/admin/${organizations[0].id}`);
  }

  return (
    <>
      <span className="eyebrow">Welcome</span>
      <h1>Your organisations</h1>
      <p className="lede">An organisation holds your websites and the people who manage them.</p>
      {organizations.length ? (
        <section className="panel">
          <ul className="list">
            {organizations.map((org) => (
              <li key={org.id}>
                <Link href={`/admin/${org.id}`}>{org.name}</Link>
                <span className="meta">{org.organizationRoles.map((role) => role.name).join(", ") || "member"}</span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      <section className="panel">
        <h2>{organizations.length ? "Create another organisation" : "Create your organisation"}</h2>
        <p className="hint" style={{ marginBottom: 12 }}>
          You&apos;ll be its admin. Invited to one already? Open the link from your invitation.
        </p>
        <CreateOrganizationForm />
      </section>
    </>
  );
}
