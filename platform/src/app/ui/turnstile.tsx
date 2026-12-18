"use client";

import React, { useEffect, useRef } from "react";
// Types.
//
type TurnstileApi = {
  render: (element: HTMLElement, options: Record<string, unknown>) => string;
  reset: (widgetId: string) => void;
  remove: (widgetId: string) => void;
};
// Main variables.
//
const SCRIPT_URL = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
// Turnstile runs on the platform's own domain: one site key for every tenant.
const tokens = new Map<string, string>();
const widgets = new Map<string, string>();
let loading: Promise<TurnstileApi> | null = null;
// Functions.
//
const loadTurnstile = function loadTurnstile(): Promise<TurnstileApi> {
  const existing = (window as Window & { turnstile?: TurnstileApi }).turnstile;
  if (existing) {
    return Promise.resolve(existing);
  }

  loading ??= new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = SCRIPT_URL;
    script.async = true;
    script.onload = () => {
      const api = (window as Window & { turnstile?: TurnstileApi }).turnstile;
      if (api) {
        resolve(api);
      } else {
        reject(new Error("Turnstile did not load"));
      }
    };
    script.onerror = () => {
      loading = null;
      reject(new Error("Turnstile did not load"));
    };
    document.head.append(script);
  });
  return loading;
};

export const getTurnstileToken = function getTurnstileToken(id: string): string {
  return tokens.get(id) ?? "";
};

export const resetTurnstile = function resetTurnstile(id: string): void {
  tokens.delete(id);
  const widgetId = widgets.get(id);
  const api = (window as Window & { turnstile?: TurnstileApi }).turnstile;
  if (widgetId && api) {
    api.reset(widgetId);
  }
};

export const TurnstileWidget = ({
  id,
  action,
  className,
  siteKey,
}: {
  id: string;
  action: string;
  className?: string;
  siteKey: string;
}) => {
  const ref = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let widgetId: string | null = null;
    let cancelled = false;

    loadTurnstile()
      .then((api) => {
        if (cancelled || !ref.current) {
          return;
        }
        widgetId = api.render(ref.current, {
          sitekey: siteKey,
          action,
          theme: "dark",
          size: "flexible",
          callback: (token: string) => tokens.set(id, token),
          "expired-callback": () => tokens.delete(id),
          "error-callback": () => tokens.delete(id),
        });
        widgets.set(id, widgetId);
      })
      .catch((error: unknown) => console.error("[precap] Turnstile", error));

    return () => {
      cancelled = true;
      tokens.delete(id);
      widgets.delete(id);
      const api = (window as Window & { turnstile?: TurnstileApi }).turnstile;
      if (widgetId && api) {
        api.remove(widgetId);
      }
    };
  }, [id, action, siteKey]);

  return <div ref={ref} className={className} />;
};
