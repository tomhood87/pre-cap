// Unit tests for the Tour Manager client, with `fetch` stubbed.

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  TourManagerUnavailableError,
  fetchTourManagerHoliday,
  withoutUnsyncedDuplicateDepartures,
} from "../src/tour-manager/index.ts";
// Main variables.
//
const connection = { graphqlEndpoint: "https://tm.example/api/graphql/", apiKey: " key " };

type Call = { url: string; init: RequestInit };
// Functions.
//
const stubFetch = function stubFetch(handler: (url: string, body: { query?: string; variables?: Record<string, unknown> }) => Response) {
  const calls: Call[] = [];
  const fn = (async (input: string | URL | Request, init: RequestInit = {}) => {
    const url = String(input);
    calls.push({ url, init });
    return handler(url, init.body ? JSON.parse(String(init.body)) : {});
  }) as typeof fetch;
  return { fn, calls };
};

const json = (value: unknown, status = 200) =>
  new Response(JSON.stringify(value), { status, headers: { "Content-Type": "application/json" } });

const holiday = () => ({
  id: "h1",
  slug: "peru",
  versions: [
    {
      id: "v1",
      extras: [
        { id: "e2", name: "Second", categories: [{ slug: "excursion" }] },
        { id: "e1", name: "First", categories: [{ slug: "excursion" }] },
      ],
      departures: [
        { start: "2027-03-01", fields: [{ name: "date_code", string: "MAR01" }] },
        { start: "2027-03-01", fields: [] },
        { start: "2027-04-01", fields: [] },
      ],
    },
  ],
});
// Tests.
//
describe("tour manager client", () => {
  it("fetches by slug, orders extras, attaches prices and drops duplicate departures", async () => {
    const { fn, calls } = stubFetch((url, body) => {
      if (url.endsWith("/graphql")) {
        return body.variables?.slug
          ? json({ data: { holiday: { id: "h1", slug: "Peru" } } })
          : json({ data: { holiday: holiday() } });
      }
      if (url.includes("/holiday_version/v1/extras")) {
        return json({ data: [{ id: "e1" }, { id: "e2" }] });
      }
      if (url.includes("/extras/e1/prices")) {
        return json({ data: [{ start: "2027-01-01", end: "2027-12-31", value: "45.00", currency: "GBP" }, { value: "50", currency: "USD" }] });
      }
      return json({}, 404);
    });

    const result = await fetchTourManagerHoliday({ connection, slug: " PERU ", fetch: fn });
    const version = result?.versions?.[0];

    assert.deepEqual(version?.extras?.map((extra) => extra.id), ["e1", "e2"]);
    assert.deepEqual(version?.extras?.[0].extraPrices?.map((price) => price.value), [45]);
    assert.equal(version?.extras?.[1].extraPrices, undefined);
    assert.deepEqual(version?.departures?.map((departure) => departure.start), ["2027-03-01", "2027-04-01"]);
    assert.equal(calls[0].url, "https://tm.example/api/graphql");
    assert.equal((calls[0].init.headers as Record<string, string>).Authorization, "Bearer key");
    assert.ok(calls.some((call) => call.url.startsWith("https://tm.example/api/holiday_version/")));
  });

  it("resolves null for an unknown slug", async () => {
    const { fn } = stubFetch(() => json({ data: { holiday: null } }));
    assert.equal(await fetchTourManagerHoliday({ connection, slug: "nope", fetch: fn }), null);
  });

  it("throws unavailable on GraphQL errors and on 4xx, retrying 5xx once", async () => {
    const errors = stubFetch(() => json({ errors: [{ message: "Bad key" }] }));
    await assert.rejects(fetchTourManagerHoliday({ connection, slug: "peru", fetch: errors.fn }), TourManagerUnavailableError);

    const server = stubFetch(() => json({}, 502));
    await assert.rejects(fetchTourManagerHoliday({ connection, slug: "peru", fetch: server.fn }), /HTTP 502/);
    assert.equal(server.calls.length, 2);
  });

  it("keeps every departure when none are synced", () => {
    const list = [{ start: "2027-03-01" }, { start: "2027-03-01" }];
    assert.equal(withoutUnsyncedDuplicateDepartures(list).length, 2);
  });
});
