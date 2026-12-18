// Tenants, defined in code until the admin app stores them. Each file's
// secrets are environment variable names, never values.

import { demoTour } from "./demoTour";
// Types.
//
import type { Tenant } from "@/lib/tenants/types";
// Main variables.
//
const demo: Tenant = {
  id: "demo",
  name: "Precap Demo Tours",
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

// The pilot, once its key and domain are confirmed:
//
// const pilot: Tenant = {
//   id: "llama",
//   name: "Llama Travel",
//   origins: ["https://www.llamatravel.com"],
//   source: { kind: "tour-manager", graphqlEndpoint: "https://<tenant>.tourmanager.../graphql", apiKeyEnv: "TENANT_LLAMA_TM_API_KEY" },
//   pathTemplate: "/holidays/{slug}",
//   ...
// };

export const TENANTS: Tenant[] = [demo];
