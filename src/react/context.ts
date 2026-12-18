"use client";

import { createContext, useContext } from "react";
// Types.
//
import type { PrecapIntegrations } from "./integrations.ts";
// Main variables.
//
export const PrecapContext = createContext<PrecapIntegrations>({});
// Functions.
//
export const usePrecapIntegrations = function usePrecapIntegrations(): PrecapIntegrations {
  return useContext(PrecapContext);
};
