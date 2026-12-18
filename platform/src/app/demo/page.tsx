import "../admin/admin.css";
import Link from "next/link";
import { CopyField } from "../admin/forms";
import { Shell } from "../ui/Shell";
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
    <Shell nav={<Link href="/">Sign in</Link>}>
      <span className="eyebrow">Try it</span>
      <h1>
        Fjords and Glaciers, <em>a demo tour</em>
      </h1>
      <p className="lede">A made-up ten-day tour with placeholder photos, to show what visitors see.</p>
      <section className="panel">
        <h2>Open the explorer</h2>
        <p className="hint" style={{ marginBottom: 16 }}>
          This is what opens when a visitor clicks the button on a tour page.
        </p>
        <Link href="/embed/demo/fjords-and-glaciers" className="btn">
          Play the demo tour
        </Link>
      </section>
      <section className="panel">
        <h2>The snippet</h2>
        <p className="hint" style={{ marginBottom: 12 }}>
          One script tag on a tour page adds the button. Each website gets its own <code>data-site</code> id in the admin app.
        </p>
        <CopyField value={snippet} label="Demo snippet" />
      </section>
    </Shell>
  );
}
