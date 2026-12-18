import { THEME_TOKENS } from "./tenants/types.ts";
// Types.
//
import type { Tenant } from "./tenants/types.ts";
// Main variables.
//
// Colours, lengths and font stacks only: no way out of the declaration.
const SAFE_VALUE = /^[#(),.%/\w\s"'-]{1,120}$/;
const FONTS_URL = /^https:\/\/fonts\.googleapis\.com\/css2\?[\w&=:;@,.+%-]+$/;
// Functions.
//
/** The tenant's tokens as CSS on the explorer, dropping anything unsafe. */
export const themeCss = function themeCss(tenant: Tenant): string {
  const declarations = THEME_TOKENS.flatMap((token) => {
    const value = tenant.theme.tokens[token]?.trim();
    return value && SAFE_VALUE.test(value) && !/url\s*\(|expression/i.test(value) ? [`--precap-${token}: ${value};`] : [];
  });

  return declarations.length ? `.precap, .precap-launcher { ${declarations.join(" ")} }` : "";
};

export const themeFontsUrl = function themeFontsUrl(tenant: Tenant): string | null {
  const url = tenant.theme.fontsUrl?.trim();
  return url && FONTS_URL.test(url) ? url : null;
};
