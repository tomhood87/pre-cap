// Code-defined sites: only the demo. Real sites are made in the admin app.

import { demoTour } from "./demoTour";
// Types.
//
import type { Tenant } from "@/lib/tenants/types";
// Main variables.
//
const demo: Tenant = {
  id: "demo",
  name: "Precap Demo Tours",
  organizationId: null,
  secrets: {},
  // The demo host page (`npm run demo:host`) and this app itself.
  origins: ["http://localhost:5050", "http://localhost:3100"],
  source: { kind: "fixture", tours: { "fjords-and-glaciers": demoTour() } },
  pathTemplate: "/tours/{slug}",
  contact: { phone: "020 0000 0000", email: "hello@example.com" },
  social: ["https://www.instagram.com/"],
  theme: {
    // The TourPostcard palette and type (zen.railaddict.com).
    tokens: {
      ink: "#11296a",
      "ink-raised": "#1d43a0",
      "ink-light": "#2a55c0",
      accent: "#f6c945",
      stamp: "#e2372a",
      "stamp-line": "#f08a80",
      paper: "#fffaf0",
      display: '"Fraunces", Georgia, serif',
      body: '"Figtree", system-ui, sans-serif',
    },
    fontsUrl: "https://fonts.googleapis.com/css2?family=Fraunces:ital,opsz,wght@0,9..144,600;0,9..144,800;1,9..144,600&family=Figtree:wght@400;500;600;700;800&display=swap",
  },
  labels: { title: "Get inspired", subtitle: "Your trip tells a story" },
  chat: { enabled: true, dailyPerVisitor: 60, monthlyBudget: 500 },
  leads: { kind: "none" },
  booking: { sectionId: "dates" },
};

// Real sites are made in the admin app (/admin) and stored in Postgres.

export const TENANTS: Tenant[] = [demo];
