// Plain text helpers for outgoing mail: no server-only, so they are testable.
// Functions.
//
/** A display name that can't break out of the header. */
export const displayName = function displayName(value: string): string {
  return value.replace(/[\r\n"<>\\,;:@]/g, " ").replace(/\s+/g, " ").trim().slice(0, 60);
};

export const escapeHtml = function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char] as string);
};

/** Strips line breaks so user text can't add headers. */
export const oneLine = function oneLine(value: string): string {
  return value.replace(/[\r\n]+/g, " ").trim();
};

