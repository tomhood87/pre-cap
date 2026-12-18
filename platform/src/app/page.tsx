import Link from "next/link";
import { appUrl } from "@/lib/appUrl";

export const dynamic = "force-dynamic";

export default function Home() {
  const snippet = `<script src="${appUrl()}/precap.js" data-tenant="demo" data-tour="fjords-and-glaciers" async></script>`;

  return (
    <main style={{ fontFamily: "system-ui, sans-serif", maxWidth: 680, margin: "64px auto", padding: "0 16px", lineHeight: 1.5 }}>
      <h1>Precap</h1>
      <p>A tour&apos;s itinerary, told as a personal, shareable story. Add it to a tour page with one script tag:</p>
      <pre style={{ whiteSpace: "pre-wrap", wordBreak: "break-all", background: "#f3f4f6", padding: 16, borderRadius: 8 }}>
        <code>{snippet}</code>
      </pre>
      <p>
        <Link href="/embed/demo/fjords-and-glaciers">Open the demo explorer</Link>
      </p>
    </main>
  );
}
