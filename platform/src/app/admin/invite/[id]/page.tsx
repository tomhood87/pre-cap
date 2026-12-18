import { signInAction } from "../../actions";
import { AcceptInvitationForm } from "../../forms";
import { getInvitation, getOrganization, isOpenInvitation } from "@/lib/auth/management";
import { getUser } from "@/lib/auth/session";
// Properties.
//
type InvitePageProps = { params: Promise<{ id: string }> };
// Main variables.
//
export const dynamic = "force-dynamic";
// Functions.
//
export default async function InvitePage({ params }: InvitePageProps) {
  const { id } = await params;
  const user = await getUser();

  if (!user) {
    return (
      <section className="panel">
        <h1>You&apos;ve been invited to Precap</h1>
        <p className="lede">Sign in, or create an account, with the email address the invitation was sent to.</p>
        <form action={signInAction}>
          <input type="hidden" name="returnTo" value={`/admin/invite/${id}`} />
          <button type="submit" className="btn">
            Sign in to accept
          </button>
        </form>
      </section>
    );
  }

  const invitation = /^[\w-]{1,64}$/.test(id) ? await getInvitation(id).catch(() => null) : null;
  const organization = invitation ? await getOrganization(invitation.organizationId).catch(() => null) : null;
  const usable = isOpenInvitation(invitation);

  return (
    <section className="panel">
      {usable && invitation && organization ? (
        <>
          <h1>Join {organization.name}</h1>
          <p className="lede">
            As {invitation.organizationRoles.map((role) => role.name).join(", ") || "member"}. The invitation is for {invitation.invitee}.
          </p>
          <AcceptInvitationForm invitationId={invitation.id} />
        </>
      ) : (
        <>
          <h1>This invitation can&apos;t be used</h1>
          <p className="lede">It may have expired, been revoked or already been accepted. Ask the person who invited you for a new one.</p>
        </>
      )}
    </section>
  );
}
