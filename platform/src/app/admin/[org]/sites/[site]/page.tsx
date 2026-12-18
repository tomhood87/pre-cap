import Link from "next/link";
import { notFound } from "next/navigation";
import { deleteSiteAction } from "../../../actions";
import { BuildMissingForm, BuildTourButton, CopyField, RefreshCatalogueForm, RefreshTourForm, ServerKeyForm, SiteSettingsForm } from "../../../forms";
import { getCatalogue } from "@/lib/catalogue";
import { appUrl } from "@/lib/appUrl";
import { requireMembership } from "@/lib/auth/session";
import { getOrganizationSite, hasServerKey, siteVersion } from "@/lib/sites";
import { THEME_TOKENS } from "@/lib/tenants/types";
import { listSnapshots } from "@/lib/tours";
import { recentUsage } from "@/lib/usage";
// Properties.
//
type SitePageProps = {
  params: Promise<{ org: string; site: string }>;
  searchParams: Promise<{ q?: string; page?: string }>;
};
// Main variables.
//
export const dynamic = "force-dynamic";
// Building snapshots (a server action on this page) fetches from Tour Manager.
export const maxDuration = 300;
const PAGE_SIZE = 25;
const METRICS = [
  ["open", "Explorer opens"],
  ["chat_question", "Chat questions"],
  ["model_answer", "Claude answers"],
  ["save", "Saved trips"],
] as const;
// Functions.
//
const when = (date: Date) => date.toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/London" });

const price = (value: number | null) => (value ? `£${value.toLocaleString("en-GB")}` : "");

export default async function SitePage({ params, searchParams }: SitePageProps) {
  const { org, site: siteId } = await params;
  const { q = "", page = "1" } = await searchParams;
  const { organization, isAdmin } = await requireMembership(org);
  const site = await getOrganizationSite(organization.id, siteId);
  if (!site) {
    notFound();
  }

  const [snapshots, usage, keyExists, catalogue, version] = await Promise.all([
    listSnapshots(site.id),
    recentUsage(site.id, 30),
    hasServerKey(site.id),
    getCatalogue(site),
    siteVersion(site.id),
  ]);
  const snapshotBySlug = new Map(snapshots.map((snapshot) => [snapshot.slug, snapshot]));
  const query = q.trim().toLowerCase().slice(0, 80);
  const matching = catalogue.entries.filter(
    (entry) => !query || entry.name.toLowerCase().includes(query) || entry.slug.includes(query) || (entry.places ?? "").toLowerCase().includes(query),
  );
  const pages = Math.max(1, Math.ceil(matching.length / PAGE_SIZE));
  const current = Math.min(pages, Math.max(1, Number(page) || 1));
  const shown = matching.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE);
  const listed = new Set(catalogue.entries.map((entry) => entry.slug));
  const unlisted = snapshots.filter((snapshot) => !listed.has(snapshot.slug));
  const pageHref = (next: number) => `?${new URLSearchParams({ ...(query ? { q: query } : {}), page: String(next) }).toString()}#tours`;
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
          <input type="hidden" name="version" value={version} />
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
                <input id="tourManagerApiKey" name="tourManagerApiKey" type="password" autoComplete="new-password" data-1p-ignore="true" data-lpignore="true" data-bwignore="true" placeholder={site.secrets.tourManagerApiKey ? "Leave blank to keep" : "Paste the key"} />
                {site.secrets.tourManagerApiKey ? (
                  <label className="check">
                    <input type="checkbox" name="clear_tourManagerApiKey" /> Remove it
                  </label>
                ) : null}
              </div>
            </div>
          </fieldset>

          <fieldset disabled={disabled}>
            <legend>Tour list and reviews</legend>
            <p className="hint" style={{ marginBottom: 12 }}>
              The tour list fills the Tours table below, so you can build snapshots and share Precap links. It can be the JSON feed
              you give Algolia, or the Algolia index itself.
            </p>
            <div className="grid">
              <div className="field">
                <label htmlFor="catalogueKind">Tour list from</label>
                <select id="catalogueKind" name="catalogueKind" defaultValue={site.catalogue?.kind ?? "none"}>
                  <option value="none">Nowhere</option>
                  <option value="feed">A JSON feed (Algolia source)</option>
                  <option value="algolia">An Algolia index</option>
                </select>
              </div>
              <div className="field">
                <label htmlFor="feedUrl">Feed URL</label>
                <input id="feedUrl" name="feedUrl" type="url" defaultValue={site.catalogue?.kind === "feed" ? site.catalogue.url : ""} placeholder="https://www.example.com/holidays/feed.json" />
                <p className="hint">On one of the allowed origins.</p>
              </div>
              <div className="field">
                <label htmlFor="algoliaAppId">Algolia application id</label>
                <input id="algoliaAppId" name="algoliaAppId" type="text" defaultValue={site.catalogue?.kind === "algolia" ? site.catalogue.appId : ""} />
              </div>
              <div className="field">
                <label htmlFor="algoliaIndex">Algolia index</label>
                <input id="algoliaIndex" name="algoliaIndex" type="text" defaultValue={site.catalogue?.kind === "algolia" ? site.catalogue.indexName : ""} />
              </div>
              <div className="field">
                <label htmlFor="algoliaSearchKey">Algolia search-only key {site.secrets.algoliaSearchKey ? "(set)" : "(not set)"}</label>
                <input id="algoliaSearchKey" name="algoliaSearchKey" type="password" autoComplete="new-password" data-1p-ignore="true" data-lpignore="true" data-bwignore="true" placeholder={site.secrets.algoliaSearchKey ? "Leave blank to keep" : ""} />
                {site.secrets.algoliaSearchKey ? (
                  <label className="check">
                    <input type="checkbox" name="clear_algoliaSearchKey" /> Remove it
                  </label>
                ) : null}
              </div>
              <div className="field field--wide">
                <label htmlFor="reviewsUrl">Reviews URL (optional)</label>
                <input id="reviewsUrl" name="reviewsUrl" type="url" defaultValue={site.reviewsUrl ?? ""} placeholder="https://www.example.com/api/precap/reviews/{slug}" />
                <p className="hint">
                  JSON with <code>{"{ text, author, date, rating, label }"}</code> per review, for the story&apos;s review slide. On one of the allowed origins.
                </p>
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
                <input id="webhookUrl" name="webhookUrl" type="password" autoComplete="new-password" data-1p-ignore="true" data-lpignore="true" data-bwignore="true" placeholder={site.secrets.webhookUrl ? "Leave blank to keep" : "https://…"} />
                {site.secrets.webhookUrl ? (
                  <label className="check">
                    <input type="checkbox" name="clear_webhookUrl" /> Remove it
                  </label>
                ) : null}
              </div>
              <div className="field">
                <label htmlFor="webhookSecret">Webhook signing secret {site.secrets.webhookSecret ? "(set)" : "(optional)"}</label>
                <input id="webhookSecret" name="webhookSecret" type="password" autoComplete="new-password" data-1p-ignore="true" data-lpignore="true" data-bwignore="true" placeholder={site.secrets.webhookSecret ? "Leave blank to keep" : ""} />
                {site.secrets.webhookSecret ? (
                  <label className="check">
                    <input type="checkbox" name="clear_webhookSecret" /> Remove it
                  </label>
                ) : null}
                <p className="hint">Signs each POST as X-Precap-Signature: sha256=…</p>
              </div>
            </div>
          </fieldset>
        </SiteSettingsForm>
      </section>

      <section className="panel" id="tours">
        <h2>Tours</h2>
        <p className="hint" style={{ marginBottom: 14 }}>
          Each tour&apos;s story is stored as a snapshot: built when first opened or here, served for an hour, refreshed daily, and kept
          serving if Tour Manager is down. Every snapshot has a Precap link you can share.
        </p>
        {isAdmin ? (
          <div className="toolbar">
            <RefreshTourForm organizationId={organization.id} siteId={site.id} />
            {(site.catalogue?.kind ?? "none") !== "none" ? (
              <>
                <RefreshCatalogueForm organizationId={organization.id} siteId={site.id} />
                <BuildMissingForm organizationId={organization.id} siteId={site.id} />
              </>
            ) : null}
          </div>
        ) : null}
        {catalogue.lastError ? <p className="status status--error">Last tour list refresh failed: {catalogue.lastError}</p> : null}
        {catalogue.entries.length ? (
          <>
            <form className="row" style={{ marginBottom: 12 }} action="#tours">
              <div className="field">
                <label htmlFor="q">Find a tour</label>
                <input id="q" name="q" type="text" defaultValue={query} placeholder="Name, slug or country" />
              </div>
              <button type="submit" className="btn btn--ghost">
                Search
              </button>
            </form>
            <p className="meta" style={{ marginBottom: 8 }}>
              {matching.length} of {catalogue.entries.length} tours
              {catalogue.fetchedAt ? ` · list updated ${when(catalogue.fetchedAt)}` : ""} · {snapshots.length} snapshots
            </p>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th scope="col">Tour</th>
                    <th scope="col">From</th>
                    <th scope="col">Snapshot</th>
                    <th scope="col">Precap</th>
                  </tr>
                </thead>
                <tbody>
                  {shown.map((entry) => {
                    const snapshot = snapshotBySlug.get(entry.slug);
                    return (
                      <tr key={entry.slug}>
                        <td>
                          <span className="tour-cell">
                            {entry.image ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img src={`${entry.image.split("?")[0]}?width=112&height=80&aspect_ratio=112%3A80&crop_gravity=center&quality=60`} alt="" loading="lazy" />
                            ) : (
                              <span className="tour-cell__blank" aria-hidden="true" />
                            )}
                            <span>
                              <strong>{entry.name}</strong>
                              <br />
                              <span className="meta">
                                {[entry.code, entry.days ? `${entry.days} days` : null, entry.places].filter(Boolean).join(" · ")}
                              </span>
                            </span>
                          </span>
                        </td>
                        <td>{price(entry.fromPrice)}</td>
                        <td>
                          {snapshot ? (
                            <>
                              <span className={`pill ${snapshot.ready ? "pill--ok" : "pill--warn"}`}>{snapshot.ready ? "Ready" : "Too thin"}</span>
                              <br />
                              <span className="meta">{when(snapshot.fetchedAt)}</span>
                              {snapshot.lastError ? (
                                <>
                                  <br />
                                  <span className="meta">Last refresh failed</span>
                                </>
                              ) : null}
                            </>
                          ) : (
                            <span className="pill">None yet</span>
                          )}
                        </td>
                        <td>
                          <span className="inline-form">
                            {snapshot?.ready ? (
                              <a className="btn btn--small" href={`/p/${site.id}/${entry.slug}`} target="_blank" rel="noopener">
                                Open
                              </a>
                            ) : null}
                            {isAdmin ? (
                              <BuildTourButton organizationId={organization.id} siteId={site.id} slug={entry.slug} label={snapshot ? "Rebuild" : "Build"} />
                            ) : null}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {pages > 1 ? (
              <p className="row" style={{ marginTop: 12 }}>
                {current > 1 ? (
                  <a className="btn btn--ghost btn--small" href={pageHref(current - 1)}>
                    Previous
                  </a>
                ) : null}
                <span className="meta">
                  Page {current} of {pages}
                </span>
                {current < pages ? (
                  <a className="btn btn--ghost btn--small" href={pageHref(current + 1)}>
                    Next
                  </a>
                ) : null}
              </p>
            ) : null}
          </>
        ) : (site.catalogue?.kind ?? "none") === "none" ? (
          <p className="hint">Add a tour list in Settings to see every tour here.</p>
        ) : (
          <p className="hint">No tours yet: refresh the tour list.</p>
        )}
        {unlisted.length ? (
          <>
            <h2 style={{ marginTop: 22 }}>Other snapshots</h2>
            <ul className="list">
              {unlisted.map((snapshot) => (
                <li key={snapshot.slug}>
                  <span>
                    <code>{snapshot.slug}</code> <span className="meta">· {when(snapshot.fetchedAt)}</span>
                  </span>
                  {snapshot.ready ? (
                    <a href={`/p/${site.id}/${snapshot.slug}`} target="_blank" rel="noopener">
                      Open Precap
                    </a>
                  ) : (
                    <span className="pill pill--warn">Too thin</span>
                  )}
                </li>
              ))}
            </ul>
          </>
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
