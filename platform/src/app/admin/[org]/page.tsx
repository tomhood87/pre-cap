import Link from "next/link";
import { changeRoleAction, removeMemberAction, revokeInvitationAction } from "../actions";
import { CreateSiteForm, InviteForm } from "../forms";
import { isOpenInvitation, listInvitations, listMembers } from "@/lib/auth/management";
import { requireMembership } from "@/lib/auth/session";
import { ensureOrganization, listSites } from "@/lib/sites";
// Properties.
//
type OrganizationPageProps = { params: Promise<{ org: string }> };
// Main variables.
//
export const dynamic = "force-dynamic";
// Functions.
//
export default async function OrganizationPage({ params }: OrganizationPageProps) {
  const { org } = await params;
  const { user, organization, isAdmin } = await requireMembership(org);
  await ensureOrganization(organization.id, organization.name);

  const [sites, members, invitations] = await Promise.all([
    listSites(organization.id),
    listMembers(organization.id),
    isAdmin ? listInvitations(organization.id) : Promise.resolve([]),
  ]);
  const pending = invitations.filter(isOpenInvitation);

  return (
    <>
      <p className="crumbs">
        <Link href="/admin">Organisations</Link>
      </p>
      <span className="eyebrow">Organisation</span>
      <h1>{organization.name}</h1>
      <p className="lede">{isAdmin ? "You're an admin of this organisation." : "You're a member: you can see sites and snippets."}</p>

      <section className="panel">
        <h2>Websites</h2>
        {sites.length ? (
          <ul className="list">
            {sites.map((site) => (
              <li key={site.id}>
                <Link href={`/admin/${organization.id}/sites/${site.id}`}>{site.name}</Link>
                <span className="meta">
                  {site.settings.source.kind === "tour-manager" ? "Tour Manager" : "No data source yet"} ·{" "}
                  {site.settings.origins.length ? site.settings.origins.join(", ") : "no allowed origins"}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="hint">No websites yet.{isAdmin ? " Add one to get its snippet." : ""}</p>
        )}
        {isAdmin ? (
          <div style={{ marginTop: 16 }}>
            <CreateSiteForm organizationId={organization.id} />
          </div>
        ) : null}
      </section>

      <section className="panel">
        <h2>People</h2>
        <ul className="list">
          {members.map((member) => {
            const role = member.organizationRoles.some((entry) => entry.name === "admin") ? "admin" : "member";
            const isSelf = member.id === user.id;
            return (
              <li key={member.id}>
                <span>
                  {member.name || member.primaryEmail || member.username || member.id}
                  {isSelf ? <span className="meta"> (you)</span> : null}
                  {member.name && member.primaryEmail ? <span className="meta"> · {member.primaryEmail}</span> : null}
                </span>
                {isAdmin && !isSelf ? (
                  <span className="inline-form">
                    <form action={changeRoleAction} className="inline-form">
                      <input type="hidden" name="organizationId" value={organization.id} />
                      <input type="hidden" name="userId" value={member.id} />
                      <input type="hidden" name="role" value={role === "admin" ? "member" : "admin"} />
                      <button type="submit" className="btn btn--ghost">
                        {role === "admin" ? "Make member" : "Make admin"}
                      </button>
                    </form>
                    <form action={removeMemberAction} className="inline-form">
                      <input type="hidden" name="organizationId" value={organization.id} />
                      <input type="hidden" name="userId" value={member.id} />
                      <button type="submit" className="btn btn--danger">
                        Remove
                      </button>
                    </form>
                  </span>
                ) : (
                  <span className="meta">{role}</span>
                )}
              </li>
            );
          })}
        </ul>

        {isAdmin ? (
          <>
            {pending.length ? (
              <>
                <h2 style={{ marginTop: 20 }}>Pending invitations</h2>
                <ul className="list">
                  {pending.map((invitation) => (
                    <li key={invitation.id}>
                      <span>
                        {invitation.invitee}
                        <span className="meta">
                          {" "}
                          · {invitation.organizationRoles.map((role) => role.name).join(", ") || "member"} · until{" "}
                          {new Date(invitation.expiresAt).toLocaleDateString("en-GB")}
                        </span>
                      </span>
                      <form action={revokeInvitationAction}>
                        <input type="hidden" name="organizationId" value={organization.id} />
                        <input type="hidden" name="invitationId" value={invitation.id} />
                        <button type="submit" className="btn btn--danger">
                          Revoke
                        </button>
                      </form>
                    </li>
                  ))}
                </ul>
              </>
            ) : null}
            <h2 style={{ marginTop: 20 }}>Invite someone</h2>
            <InviteForm organizationId={organization.id} />
          </>
        ) : null}
      </section>
    </>
  );
}
