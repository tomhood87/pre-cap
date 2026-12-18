import { randomInt } from "node:crypto";
// Main variables.
//
// No look-alikes (0/o, 1/l/i): shared links get read aloud and retyped.
const ALPHABET = "abcdefghjkmnpqrstuvwxyz23456789";
const ID_LENGTH = 12;
const ID = new RegExp(`^[${ALPHABET}]{${ID_LENGTH}}$`);
export const SHARE_FORMATS = ["story", "post", "pin", "og"] as const;
export type ShareImageFormat = (typeof SHARE_FORMATS)[number];
// Functions.
//
export const isShareId = function isShareId(value: string): boolean {
  return ID.test(value);
};

export const newShareId = function newShareId(): string {
  return Array.from({ length: ID_LENGTH }, () => ALPHABET[randomInt(ALPHABET.length)]).join("");
};

export const isShareFormat = function isShareFormat(value: string): value is ShareImageFormat {
  return (SHARE_FORMATS as readonly string[]).includes(value);
};

