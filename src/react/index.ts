// Precap React UI. Render `PrecapLauncher` with a `PrecapTour` from a client
// component; the overlay loads in its own chunk when the visitor shows
// interest. Hosts that draw their own button (the hosted embed) render
// `PrecapExplorer` instead. Styles live in `@mrzen/precap/scss/precap.scss`.

export { PrecapLauncher } from "./Launcher.tsx";
export { PrecapExplorer } from "./Explorer.tsx";
export type { PrecapLauncherLabels, PrecapLauncherProps } from "./Launcher.tsx";
export type { PrecapExplorerProps } from "./Explorer.tsx";
export type {
  PrecapChallenge,
  PrecapEvent,
  PrecapIntegrations,
  PrecapSavedTrip,
  PrecapShare,
  PrecapShareLink,
} from "./integrations.ts";
