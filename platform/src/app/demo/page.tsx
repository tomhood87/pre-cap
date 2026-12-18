import "../admin/admin.css";
import Link from "next/link";
import { CopyField } from "../admin/forms";
import { appUrl } from "@/lib/appUrl";
// Types.
//
import type { Metadata } from "next";
// Main variables.
//
export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Precap demo" };
// Functions.
//
export default function Demo() {
  const snippet = `<script src="${appUrl()}/precap.js" data-site="demo" data-tour="fjords-and-glaciers" async></script>`;

  return (
    <div className="admin-page">
      <div className="admin">
        <header className="admin-bar">
          <Link href="/">Precap</Link>
        </header>
        <main>
          <h1>Demo</h1>
          <p className="lede">A made-up tour, &ldquo;Fjords and Glaciers&rdquo;, with placeholder photos.</p>
          <section className="panel">
            <h2>Try the explorer</h2>
            <p className="hint" style={{ marginBottom: 12 }}>
              This is what visitors see when they click the button on a tour page.
            </p>
            <Link href="/embed/demo/fjords-and-glaciers" className="btn">
              Open the demo explorer
            </Link>
          </section>
          <section className="panel">
            <h2>The snippet</h2>
            <p className="hint" style={{ marginBottom: 12 }}>
              One script tag on a tour page adds the button. Each website gets its own <code>data-site</code> id in the admin app.
            </p>
            <CopyField value={snippet} label="Demo snippet" />
          </section>
        </main>
      </div>
    </div>
  );
}
