import Link from "next/link";
import { notFound } from "next/navigation";
import { deleteSiteAction } from "../../../actions";
import { CopyField, RefreshTourForm, ServerKeyForm, SiteSettingsForm } from "../../../forms";
import { appUrl } from "@/lib/appUrl";
import { requireMembership } from "@/lib/auth/session";
import { getOrganizationSite, hasServerKey } from "@/lib/sites";
import { THEME_TOKENS } from "@/lib/tenants/types";
import { listSnapshots } from "@/lib/tours";
import { recentUsage } from "@/lib/usage";
// Properties.
//
type SitePageProps = { params: Promise<{ org: string; site: string }> };
// Main variables.
//
export const dynamic = "force-dynamic";
const METRICS = [
  ["open", "Explorer opens"],
  ["chat_question", "Chat questions"],
  ["model_answer", "Claude answers"],
  ["save", "Saved trips"],
] as const;
// Functions.
//
const when = (date: Date) => date.toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/London" });

export default async function SitePage({ params }: SitePageProps) {
  const { org, site: siteId } = await params;
  const { organization, isAdmin } = await requireMembership(org);
  const site = await getOrganizationSite(organization.id, siteId);
  if (!site) {
    notFound();
  }

  const [snapshots, usage, keyExists] = await Promise.all([listSnapshots(site.id), recentUsage(site.id, 30), hasServerKey(site.id)]);
  const totals = new Map<string, number>();
  for (const row of usage) {
    totals.set(row.metric, (totals.get(row.metric) ?? 0) + row.count);
  }

  const app = appUrl();
  const snippet = `<script src="${app}/precap.js" data-site="${site.id}" async></script>`;
  const source = site.source.kind === "tour-manager" ? site.source : null;
  const disabled = !isAdmin;

  return (
    <>
      <p className="crumbs">
        <Link href={`/admin/${organization.id}`}>{organization.name}</Link>
      </p>
      <span className="eyebrow">Website</span>
      <h1>{site.name}</h1>
      <p className="lede">
        Site ID <code>{site.id}</code>
      </p>

      <section className="panel">
        <h2>Snippet</h2>
        <p className="hint" style={{ marginBottom: 10 }}>
          Add this to the tour page template, before <code>&lt;/body&gt;</code>. It reads the tour from the page&apos;s last path
          segment; add <code>data-tour=&quot;slug&quot;</code> if your URLs differ. The button only shows on allowed origins below and for
          tours with enough content.
        </p>
        <CopyField value={snippet} label="Snippet" />
      </section>

      <section className="panel">
        <h2>Last 30 days</h2>
        <div className="grid">
          {METRICS.map(([metric, label]) => (
            <div key={metric} className="stat">
              <span className="stat__value">{(totals.get(metric) ?? 0).toLocaleString("en-GB")}</span>
              <span className="meta">{label}</span>
            </div>
          ))}
        </div>
      </section>

      <section className="panel">
        <h2>Settings</h2>
        {isAdmin ? null : <p className="hint">Only admins can change settings.</p>}
        <SiteSettingsForm>
          <input type="hidden" name="organizationId" value={organization.id} />
          <input type="hidden" name="siteId" value={site.id} />
          <fieldset disabled={disabled}>
            <legend>Website</legend>
            <div className="grid">
              <div className="field">
                <label htmlFor="name">Operator name, as visitors know it</label>
                <input id="name" name="name" type="text" defaultValue={site.name} required />
              </div>
              <div className="field">
                <label htmlFor="pathTemplate">Tour page path</label>
                <input id="pathTemplate" name="pathTemplate" type="text" defaultValue={site.pathTemplate} />
                <p className="hint">With {"{slug}"}, e.g. /holidays/{"{slug}"}</p>
              </div>
              <div className="field field--wide">
                <label htmlFor="origins">Allowed origins, one per line</label>
                <textarea id="origins" name="origins" defaultValue={site.origins.join("\n")} placeholder="https://www.example.com" />
                <p className="hint">Only these sites can show the explorer. Include staging if you test there.</p>
              </div>
            </div>
          </fieldset>

          <fieldset disabled={disabled}>
            <legend>Tour data: Tour Manager</legend>
            <div className="grid">
              <div className="field">
                <label htmlFor="graphqlEndpoint">GraphQL endpoint</label>
                <input id="graphqlEndpoint" name="graphqlEndpoint" type="url" defaultValue={source?.graphqlEndpoint ?? ""} placeholder="https://…/graphql" />
              </div>
              <div className="field">
                <label htmlFor="tourManagerApiKey">API key {site.secrets.tourManagerApiKey ? "(set)" : "(not set)"}</label>
                <input id="tourManagerApiKey" name="tourManagerApiKey" type="password" autoComplete="off" placeholder={site.secrets.tourManagerApiKey ? "Leave blank to keep" : "Paste the key"} />
                {site.secrets.tourManagerApiKey ? (
                  <label className="check">
                    <input type="checkbox" name="clear_tourManagerApiKey" /> Remove the key
                  </label>
                ) : null}
              </div>
            </div>
          </fieldset>

          <fieldset disabled={disabled}>
            <legend>Contact, shown when the chat can&apos;t answer</legend>
            <div className="grid">
              <div className="field">
                <label htmlFor="phone">Phone</label>
                <input id="phone" name="phone" type="text" defaultValue={site.contact.phone} />
              </div>
              <div className="field">
                <label htmlFor="email">Email</label>
                <input id="email" name="email" type="email" defaultValue={site.contact.email} />
              </div>
              <div className="field field--wide">
                <label htmlFor="social">Social profile URLs, one per line</label>
                <textarea id="social" name="social" defaultValue={site.social.join("\n")} />
              </div>
            </div>
          </fieldset>

          <fieldset disabled={disabled}>
            <legend>Look and wording</legend>
            <div className="grid">
              {THEME_TOKENS.map((token) => (
                <div className="field" key={token}>
                  <label htmlFor={`theme_${token}`}>--precap-{token}</label>
                  <input id={`theme_${token}`} name={`theme_${token}`} type="text" defaultValue={site.theme.tokens[token] ?? ""} />
                </div>
              ))}
              <div className="field field--wide">
                <label htmlFor="fontsUrl">Google Fonts stylesheet URL</label>
                <input id="fontsUrl" name="fontsUrl" type="url" defaultValue={site.theme.fontsUrl ?? ""} placeholder="https://fonts.googleapis.com/css2?family=…" />
              </div>
              <div className="field">
                <label htmlFor="labelTitle">Button title</label>
                <input id="labelTitle" name="labelTitle" type="text" defaultValue={site.labels.title ?? ""} placeholder="Get inspired" />
              </div>
              <div className="field">
                <label htmlFor="labelSubtitle">Button subtitle</label>
                <input id="labelSubtitle" name="labelSubtitle" type="text" defaultValue={site.labels.subtitle ?? ""} placeholder="Your trip tells a story" />
              </div>
              <div className="field field--wide">
                <label htmlFor="labelTip">First-visit tip</label>
                <input id="labelTip" name="labelTip" type="text" defaultValue={site.labels.tip ?? ""} />
              </div>
              <div className="field">
                <label htmlFor="sectionId">Dates section id on the tour page</label>
                <input id="sectionId" name="sectionId" type="text" defaultValue={site.booking.sectionId ?? ""} placeholder="dates-prices" />
              </div>
            </div>
          </fieldset>

          <fieldset disabled={disabled}>
            <legend>Chat</legend>
            <div className="grid">
              <label className="check">
                <input type="checkbox" name="chatEnabled" defaultChecked={site.chat.enabled} /> Chat on
              </label>
              <div className="field">
                <label htmlFor="dailyPerVisitor">Questions per visitor per day</label>
                <input id="dailyPerVisitor" name="dailyPerVisitor" type="number" min={1} defaultValue={site.chat.dailyPerVisitor} />
              </div>
              <div className="field">
                <label htmlFor="monthlyBudget">Claude answers per month</label>
                <input id="monthlyBudget" name="monthlyBudget" type="number" min={0} defaultValue={site.chat.monthlyBudget} />
                <p className="hint">After this, answers come from built-in rules.</p>
              </div>
              <div className="field">
                <label htmlFor="chatModel">Model (optional)</label>
                <input id="chatModel" name="chatModel" type="text" defaultValue={site.chat.model ?? ""} placeholder="claude-opus-5-5" />
              </div>
            </div>
          </fieldset>

          <fieldset disabled={disabled}>
            <legend>Saved trips</legend>
            <div className="grid">
              <div className="field">
                <label htmlFor="leadsKind">Send to</label>
                <select id="leadsKind" name="leadsKind" defaultValue={site.leads.kind}>
                  <option value="none">Nowhere (kept on the visitor&apos;s device)</option>
                  <option value="webhook">Webhook</option>
                  <option value="basin">Basin form</option>
                </select>
              </div>
              <div className="field">
                <label htmlFor="basinFormId">Basin form id</label>
                <input id="basinFormId" name="basinFormId" type="text" defaultValue={site.leads.kind === "basin" ? site.leads.formId : ""} />
              </div>
              <div className="field">
                <label htmlFor="webhookUrl">Webhook URL {site.secrets.webhookUrl ? "(set)" : "(not set)"}</label>
                <input id="webhookUrl" name="webhookUrl" type="password" autoComplete="off" placeholder={site.secrets.webhookUrl ? "Leave blank to keep" : "https://…"} />
              </div>
              <div className="field">
                <label htmlFor="webhookSecret">Webhook signing secret {site.secrets.webhookSecret ? "(set)" : "(optional)"}</label>
                <input id="webhookSecret" name="webhookSecret" type="password" autoComplete="off" placeholder={site.secrets.webhookSecret ? "Leave blank to keep" : ""} />
                <p className="hint">Signs each POST as X-Precap-Signature: sha256=…</p>
              </div>
            </div>
          </fieldset>
        </SiteSettingsForm>
      </section>

      <section className="panel">
        <h2>Tours</h2>
        <p className="hint" style={{ marginBottom: 12 }}>
          Each tour is stored as a snapshot when first opened, served for an hour, refreshed daily, and kept serving if Tour Manager is
          down. Load one now to check the connection.
        </p>
        {isAdmin ? <RefreshTourForm organizationId={organization.id} siteId={site.id} /> : null}
        {snapshots.length ? (
          <div className="table-wrap" style={{ marginTop: 16 }}>
            <table>
              <thead>
                <tr>
                  <th scope="col">Tour</th>
                  <th scope="col">Story</th>
                  <th scope="col">Updated</th>
                  <th scope="col">Last problem</th>
                </tr>
              </thead>
              <tbody>
                {snapshots.map((snapshot) => (
                  <tr key={snapshot.slug}>
                    <td>
                      <code>{snapshot.slug}</code>
                    </td>
                    <td>{snapshot.ready ? "Ready" : "Too little content"}</td>
                    <td>{when(snapshot.fetchedAt)}</td>
                    <td className="meta">{snapshot.lastError ?? "None"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
      </section>

      {isAdmin ? (
        <section className="panel">
          <h2>Server key</h2>
          <p className="hint" style={{ marginBottom: 12 }}>
            For your systems, not the page: call <code>POST {app}/v1/revalidate/{site.id}</code> with{" "}
            <code>Authorization: Bearer &lt;key&gt;</code> and <code>{`{ "slug": "…" }`}</code> when a tour changes in Tour Manager.
          </p>
          <ServerKeyForm organizationId={organization.id} siteId={site.id} hasKey={keyExists} />
        </section>
      ) : null}

      {isAdmin ? (
        <section className="panel">
          <h2>Remove this website</h2>
          <p className="hint" style={{ marginBottom: 12 }}>
            The snippet stops working at once and the stored tours are deleted.
          </p>
          <form action={deleteSiteAction}>
            <input type="hidden" name="organizationId" value={organization.id} />
            <input type="hidden" name="siteId" value={site.id} />
            <button type="submit" className="btn btn--danger">
              Remove {site.name}
            </button>
          </form>
        </section>
      ) : null}
    </>
  );
}
