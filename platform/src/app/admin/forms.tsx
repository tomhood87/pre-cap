"use client";

import React, { useActionState, useState } from "react";
import {
  acceptInvitationAction,
  buildMissingSnapshotsAction,
  refreshCatalogueAction,
  createOrganizationAction,
  createSiteAction,
  inviteAction,
  refreshTourAction,
  rotateServerKeyAction,
  updateSiteAction,
} from "./actions";
// Types.
//
import type { ReactNode } from "react";
import type { ActionState } from "./state";
// Functions.
//
const Status = ({ state }: { state: ActionState }) =>
  state ? (
    <p className={`status ${state.ok ? "status--ok" : "status--error"}`} role={state.ok ? "status" : "alert"}>
      {state.message}
    </p>
  ) : null;

export const CopyField = ({ value, label }: { value: string; label: string }) => {
  const [copied, setCopied] = useState(false);

  return (
    <div className="field">
      <code className="code" aria-label={label}>
        {value}
      </code>
      <div>
        <button
          type="button"
          className="btn btn--ghost"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(value);
              setCopied(true);
            } catch {
              setCopied(false);
            }
          }}
        >
          {copied ? "Copied" : "Copy"}
        </button>
      </div>
    </div>
  );
};

const Submit = ({ pending, children, variant }: { pending: boolean; children: ReactNode; variant?: "ghost" | "danger" }) => (
  <button type="submit" className={`btn${variant ? ` btn--${variant}` : ""}`} disabled={pending}>
    {pending ? "Working…" : children}
  </button>
);

export const CreateOrganizationForm = () => {
  const [state, action, pending] = useActionState(createOrganizationAction, null);

  return (
    <form action={action}>
      <div className="row">
        <div className="field">
          <label htmlFor="org-name">Organisation name</label>
          <input id="org-name" name="name" type="text" required minLength={2} maxLength={80} placeholder="e.g. Llama Travel" />
        </div>
        <Submit pending={pending}>Create organisation</Submit>
      </div>
      <Status state={state} />
    </form>
  );
};

export const CreateSiteForm = ({ organizationId }: { organizationId: string }) => {
  const [state, action, pending] = useActionState(createSiteAction, null);

  return (
    <form action={action}>
      <input type="hidden" name="organizationId" value={organizationId} />
      <div className="row">
        <div className="field">
          <label htmlFor="site-name">Website name</label>
          <input id="site-name" name="name" type="text" required minLength={2} maxLength={80} placeholder="e.g. llamatravel.com" />
        </div>
        <Submit pending={pending}>Add website</Submit>
      </div>
      <Status state={state} />
    </form>
  );
};

/** The site settings form; `children` are its fieldsets (rendered on the server). */
export const SiteSettingsForm = ({ children }: { children: ReactNode }) => {
  const [state, action, pending] = useActionState(updateSiteAction, null);

  return (
    <form action={action}>
      {children}
      <div className="row">
        <Submit pending={pending}>Save settings</Submit>
      </div>
      <Status state={state} />
    </form>
  );
};

export const ServerKeyForm = ({ organizationId, siteId, hasKey }: { organizationId: string; siteId: string; hasKey: boolean }) => {
  const [state, action, pending] = useActionState(rotateServerKeyAction, null);

  return (
    <form action={action}>
      <input type="hidden" name="organizationId" value={organizationId} />
      <input type="hidden" name="siteId" value={siteId} />
      <Submit pending={pending} variant="ghost">
        {hasKey || state?.value ? "Replace server key" : "Create server key"}
      </Submit>
      <Status state={state} />
      {state?.value ? <CopyField value={state.value} label="Server key" /> : null}
    </form>
  );
};

export const RefreshTourForm = ({ organizationId, siteId }: { organizationId: string; siteId: string }) => {
  const [state, action, pending] = useActionState(refreshTourAction, null);

  return (
    <form action={action}>
      <input type="hidden" name="organizationId" value={organizationId} />
      <input type="hidden" name="siteId" value={siteId} />
      <div className="row">
        <div className="field">
          <label htmlFor="tour-slug">Tour slug</label>
          <input id="tour-slug" name="slug" type="text" required placeholder="e.g. peru-in-depth" pattern="[A-Za-z0-9][A-Za-z0-9-]*" />
        </div>
        <Submit pending={pending} variant="ghost">
          Load now
        </Submit>
      </div>
      <Status state={state} />
    </form>
  );
};

export const InviteForm = ({ organizationId }: { organizationId: string }) => {
  const [state, action, pending] = useActionState(inviteAction, null);

  return (
    <form action={action}>
      <input type="hidden" name="organizationId" value={organizationId} />
      <div className="row">
        <div className="field">
          <label htmlFor="invite-email">Email</label>
          <input id="invite-email" name="email" type="email" required placeholder="name@example.com" />
        </div>
        <div className="field" style={{ flex: "0 1 140px" }}>
          <label htmlFor="invite-role">Role</label>
          <select id="invite-role" name="role" defaultValue="member">
            <option value="member">Member</option>
            <option value="admin">Admin</option>
          </select>
        </div>
        <Submit pending={pending}>Invite</Submit>
      </div>
      <Status state={state} />
      {state?.value ? <CopyField value={state.value} label="Invitation link" /> : null}
    </form>
  );
};

export const AcceptInvitationForm = ({ invitationId }: { invitationId: string }) => {
  const [state, action, pending] = useActionState(acceptInvitationAction, null);

  return (
    <form action={action}>
      <input type="hidden" name="invitationId" value={invitationId} />
      <Submit pending={pending}>Accept invitation</Submit>
      <Status state={state} />
    </form>
  );
};

/** A one-button form for site-level jobs: refresh the tour list, build snapshots. */
const SiteJobForm = ({
  organizationId,
  siteId,
  action: serverAction,
  label,
}: {
  organizationId: string;
  siteId: string;
  action: typeof refreshCatalogueAction;
  label: string;
}) => {
  const [state, action, pending] = useActionState(serverAction, null);

  return (
    <form action={action}>
      <input type="hidden" name="organizationId" value={organizationId} />
      <input type="hidden" name="siteId" value={siteId} />
      <Submit pending={pending} variant="ghost">
        {label}
      </Submit>
      <Status state={state} />
    </form>
  );
};

export const RefreshCatalogueForm = (props: { organizationId: string; siteId: string }) => (
  <SiteJobForm {...props} action={refreshCatalogueAction} label="Refresh tour list" />
);

export const BuildMissingForm = (props: { organizationId: string; siteId: string }) => (
  <SiteJobForm {...props} action={buildMissingSnapshotsAction} label="Build 10 missing snapshots" />
);

/** "Build" on one tour row. */
export const BuildTourButton = ({ organizationId, siteId, slug, label }: { organizationId: string; siteId: string; slug: string; label: string }) => {
  const [state, action, pending] = useActionState(refreshTourAction, null);

  return (
    <form action={action} className="inline-form">
      <input type="hidden" name="organizationId" value={organizationId} />
      <input type="hidden" name="siteId" value={siteId} />
      <input type="hidden" name="slug" value={slug} />
      <button type="submit" className="btn btn--ghost btn--small" disabled={pending}>
        {pending ? "Building…" : label}
      </button>
      {state && !state.ok ? (
        <span className="status status--error" role="alert" style={{ margin: 0 }}>
          {state.message}
        </span>
      ) : null}
    </form>
  );
};
