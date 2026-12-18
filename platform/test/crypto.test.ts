// Site secrets are sealed with AES-GCM; a tampered or foreign value must
// read as nothing rather than throw or decrypt to garbage.

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { randomId, seal, unseal } from "../src/lib/crypto.ts";

describe("crypto", () => {
  it("round-trips sealed values", () => {
    const sealed = seal({ tourManagerApiKey: "tm-key" });
    assert.match(sealed, /^v1\./);
    assert.deepEqual(unseal(sealed), { tourManagerApiKey: "tm-key" });
  });

  it("rejects tampered and malformed values", () => {
    const parts = seal({ a: 1 }).split(".");
    parts[3] = Buffer.from("tampered").toString("base64url");
    assert.equal(unseal(parts.join(".")), null);
    assert.equal(unseal("nonsense"), null);
    assert.equal(unseal(null), null);
  });

  it("makes site ids from an unambiguous alphabet", () => {
    assert.match(randomId("site"), /^site_[a-km-np-z2-9]{16}$/);
  });
});
