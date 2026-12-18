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
    tokens: { ink: "#12304a", "ink-raised": "#1b4566", "ink-light": "#24597f", accent: "#f2b84b" },
  },
  labels: { title: "Get inspired", subtitle: "Your trip tells a story" },
  chat: { enabled: true, dailyPerVisitor: 60, monthlyBudget: 500 },
  leads: { kind: "none" },
  booking: { sectionId: "dates" },
};

// Real sites are made in the admin app (/admin) and stored in Postgres.

export const TENANTS: Tenant[] = [demo];
