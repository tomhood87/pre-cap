// The tour list is read from whatever feed a site gives Algolia; the mapping
// must read Llama's records and drop anything it can't use.

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { toCatalogueEntry } from "../src/lib/catalogueEntry.ts";

const record = JSON.parse(readFileSync(new URL("./fixtures/llama-feed-record.json", import.meta.url), "utf8"));

describe("catalogue", () => {
  it("maps a Llama Algolia feed record", () => {
    assert.deepEqual(toCatalogueEntry(record), {
      slug: "incas-and-conquistadors-of-peru",
      name: "Incas & Conquistadors of Peru",
      code: "P00",
      image: record.images[0].card,
      fromPrice: 2029,
      days: 12,
      places: "Peru",
      months: "Mar-Nov",
    });
  });

  it("drops records without a usable slug or name, and non-https images", () => {
    assert.equal(toCatalogueEntry({ name: "No slug" }), null);
    assert.equal(toCatalogueEntry({ slug: "../etc/passwd", name: "Bad" }), null);
    assert.equal(toCatalogueEntry({ slug: "ok", name: "Ok", image: "http://insecure.example/x.jpg" })?.image, null);
  });

  it("reads common alternatives to Llama's field names", () => {
    const entry = toCatalogueEntry({ slug: "Alt-Tour", title: "Alt", price: "999", days: 8, image: "https://cdn.example/a.jpg" });
    assert.equal(entry?.slug, "alt-tour");
    assert.equal(entry?.fromPrice, 999);
    assert.equal(entry?.days, 8);
  });
});
