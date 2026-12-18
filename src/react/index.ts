// Precap React UI. Render `PrecapLauncher` with a `PrecapTour` from a client
// component; the overlay loads in its own chunk when the visitor shows
// interest. Styles live in `@mrzen/precap/scss/precap.scss`.

export { PrecapLauncher } from "./Launcher.tsx";
export type { PrecapLauncherLabels, PrecapLauncherProps } from "./Launcher.tsx";
export type { PrecapChallenge, PrecapEvent, PrecapIntegrations, PrecapSavedTrip } from "./integrations.ts";
