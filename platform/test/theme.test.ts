// The theme is the one place tenant config becomes CSS, so it must not be a
// way to inject anything else.

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { themeCss, themeFontsUrl } from "../src/lib/theme.ts";
// Types.
//
import type { Tenant } from "../src/lib/tenants/types.ts";
// Functions.
//
const tenant = (theme: Tenant["theme"]) => ({ theme }) as Tenant;
// Tests.
//
describe("theme", () => {
  it("writes known tokens only", () => {
    const css = themeCss(tenant({ tokens: { ink: "#003747", display: '"Playfair Display", serif', nope: "red" } as Tenant["theme"]["tokens"] }));
    assert.equal(css, '.precap, .precap-launcher { --precap-ink: #003747; --precap-display: "Playfair Display", serif; }');
  });

  it("drops values that could escape the declaration", () => {
    for (const value of ["red; } body { display: none", "url(https://evil.example/x)", "</style><script>", "expression(alert(1))"]) {
      assert.equal(themeCss(tenant({ tokens: { accent: value } })), "", value);
    }
  });

  it("accepts Google Fonts stylesheets only", () => {
    assert.equal(
      themeFontsUrl(tenant({ tokens: {}, fontsUrl: "https://fonts.googleapis.com/css2?family=Inter:wght@400;700&display=swap" })),
      "https://fonts.googleapis.com/css2?family=Inter:wght@400;700&display=swap",
    );
    assert.equal(themeFontsUrl(tenant({ tokens: {}, fontsUrl: "https://evil.example/fonts.css" })), null);
  });
});
