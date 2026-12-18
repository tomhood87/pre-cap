// Unit tests for the server helpers. No network: the model client is a stub.

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildPrecapSystemPrompt,
  isValidChatPass,
  issueChatPass,
  readPrecapChatRequest,
  streamPrecapAnswer,
} from "../src/server/index.ts";
// Types.
//
import type Anthropic from "@anthropic-ai/sdk";
import type { PrecapTour } from "../src/types.ts";
// Main variables.
//
const tour = {
  name: "Sample Tour",
  code: "S01",
  days: 4,
  nights: 3,
  maxGroup: 18,
  highlights: [],
  included: "Flights and hotels.",
  offer: null,
  places: [],
  itinerary: [],
  excursions: [],
  exclusive: [],
  upgrades: [],
  departures: [{ start: "2027-03-22", end: "2027-03-25", price: 2159, was: null, single: 650, status: null, offer: null }],
  reviews: { rating: null, count: 0, items: [] },
  contact: { phone: "000", email: "team@example.com" },
} as unknown as PrecapTour;

const readAll = async function readAll(stream: ReadableStream<Uint8Array>): Promise<string> {
  return new Response(stream).text();
};

describe("chat request", () => {
  it("needs a slug and a question, and trims the rest", () => {
    assert.equal(readPrecapChatRequest({ slug: "x" }), null);
    const request = readPrecapChatRequest({
      slug: "sample-tour",
      question: "  Is it hot?  ",
      month: "March",
      history: [{ role: "assistant", text: "Hi" }, { role: "user", text: "Hello" }, { role: "system", text: "x" }],
    });
    assert.deepEqual(request, {
      slug: "sample-tour",
      question: "Is it hot?",
      history: [{ role: "user", text: "Hello" }],
      month: "",
      token: null,
      pass: null,
    });
  });
});

describe("chat pass", () => {
  it("is valid for its own tour and secret only", () => {
    const pass = issueChatPass("sample-tour", "secret");
    assert.equal(isValidChatPass(pass, "sample-tour", "secret"), true);
    assert.equal(isValidChatPass(pass, "other-tour", "secret"), false);
    assert.equal(isValidChatPass(pass, "sample-tour", "other"), false);
    assert.equal(isValidChatPass(issueChatPass("sample-tour", "secret", -10), "sample-tour", "secret"), false);
  });
});

describe("answers", () => {
  it("names the operator and grounds on the tour", () => {
    const prompt = buildPrecapSystemPrompt(tour, "Example Travel");
    assert.match(prompt, /Example Travel's page for one small-group tour: Sample Tour/);
    assert.match(prompt, /TOUR_DATA:\n\{/);
  });

  it("answers from the rules when the model call fails", async () => {
    const failing = {
      beta: {
        messages: {
          stream: () => {
            throw new Error("offline");
          },
        },
      },
    } as unknown as Anthropic;
    const text = await readAll(
      streamPrecapAnswer({ tour, question: "How big are the groups?", operator: "Example Travel", client: failing, onError: () => {} }),
    );
    assert.match(text, /maximum of 18 people/);
  });
});
