/** Where to go after sign-in (an invitation link), kept in a short-lived cookie. */
export const RETURN_COOKIE = "precap_return";

export const isReturnPath = function isReturnPath(value: string): boolean {
  return /^\/admin(\/[\w/-]*)?$/.test(value);
};
