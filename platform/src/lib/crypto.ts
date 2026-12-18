import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
// Main variables.
//
const VERSION = "v1";
// Functions.
//
/** The 32-byte key from `PRECAP_ENCRYPTION_KEY` (base64). Locally a fixed
 * development key stands in, so nothing real should be stored that way. */
const key = function key(): Buffer {
  const configured = process.env.PRECAP_ENCRYPTION_KEY?.trim();
  if (configured) {
    const bytes = Buffer.from(configured, "base64");
    if (bytes.length !== 32) {
      throw new Error("PRECAP_ENCRYPTION_KEY must be 32 bytes, base64 encoded");
    }
    return bytes;
  }

  if (process.env.VERCEL_ENV) {
    throw new Error("PRECAP_ENCRYPTION_KEY is not set");
  }
  return createHash("sha256").update("precap-local-development-only").digest();
};

/** AES-256-GCM: `v1.<iv>.<tag>.<ciphertext>`, base64url. */
export const seal = function seal(value: unknown): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(), iv);
  const data = Buffer.concat([cipher.update(JSON.stringify(value), "utf8"), cipher.final()]);
  return [VERSION, iv, cipher.getAuthTag(), data].map((part) => (typeof part === "string" ? part : part.toString("base64url"))).join(".");
};

export const unseal = function unseal<T>(sealed: string | null | undefined): T | null {
  if (!sealed) {
    return null;
  }

  const [version, iv, tag, data] = sealed.split(".");
  if (version !== VERSION || !iv || !tag || !data) {
    return null;
  }

  try {
    const decipher = createDecipheriv("aes-256-gcm", key(), Buffer.from(iv, "base64url"));
    decipher.setAuthTag(Buffer.from(tag, "base64url"));
    const text = Buffer.concat([decipher.update(Buffer.from(data, "base64url")), decipher.final()]).toString("utf8");
    return JSON.parse(text) as T;
  } catch {
    return null;
  }
};

export const sha256 = function sha256(value: string): string {
  return createHash("sha256").update(value).digest("hex");
};

/** Random ids and keys: `site_` + 16 base32 characters, or a 32-byte key. */
export const randomId = function randomId(prefix: string, length = 16): string {
  const alphabet = "abcdefghijkmnpqrstuvwxyz23456789";
  const bytes = randomBytes(length);
  return `${prefix}_${[...bytes].map((byte) => alphabet[byte % alphabet.length]).join("")}`;
};

export const randomKey = function randomKey(prefix: string): string {
  return `${prefix}_${randomBytes(32).toString("base64url")}`;
};
