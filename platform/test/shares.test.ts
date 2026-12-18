// Share ids must be unguessable and URL-safe, and the mail helpers must stop
// user text from breaking out of an email's HTML or headers.

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { displayName, escapeHtml, oneLine } from "../src/lib/mailText.ts";
import { isShareFormat, isShareId, newShareId } from "../src/lib/shareIds.ts";

describe("share ids", () => {
  it("makes 12 look-alike-free characters, and no two the same", () => {
    const ids = new Set(Array.from({ length: 500 }, newShareId));
    assert.equal(ids.size, 500);
    for (const id of ids) {
      assert.match(id, /^[abcdefghjkmnpqrstuvwxyz23456789]{12}$/);
      assert.ok(isShareId(id));
    }
  });

  it("rejects anything that is not an id", () => {
    for (const bad of ["", "short", "ABCDEFGHJKMN", "abcdefghjkm!", "abcdefghjkmn1", "../../etc/passwd", "abcdefghjkmnp"]) {
      assert.equal(isShareId(bad), false, bad);
    }
  });

  it("knows the picture formats", () => {
    for (const format of ["story", "post", "pin", "og"]) {
      assert.ok(isShareFormat(format));
    }
    assert.equal(isShareFormat("gif"), false);
    assert.equal(isShareFormat("__proto__"), false);
  });
});

describe("mail text", () => {
  it("escapes HTML", () => {
    assert.equal(escapeHtml(`<a href="x">Tom's & co</a>`), "&lt;a href=&quot;x&quot;&gt;Tom&#39;s &amp; co&lt;/a&gt;");
  });

  it("keeps header text on one line", () => {
    assert.equal(oneLine("hi\r\nBcc: evil@example.com"), "hi Bcc: evil@example.com");
  });

  it("cleans a sender display name", () => {
    assert.equal(displayName('Tom "x" <a@b.co>, via\r\nAltura'), "Tom x a b.co via Altura");
    assert.equal(displayName("a".repeat(100)).length, 60);
  });
});
