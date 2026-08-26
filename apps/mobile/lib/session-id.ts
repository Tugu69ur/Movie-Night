/**
 * A per-launch identifier, for view counting.
 *
 * The app process is the session here — there is no tab to close — so this is a module constant
 * that lives until the app is killed. Deliberately not persisted: "once per session" (§6) would
 * become "once ever on this phone" if it survived a restart.
 *
 * Not `crypto.randomUUID`, which React Native's runtime does not provide without a polyfill.
 * This is not a security control — the database enforces the threshold and the uniqueness — so
 * a collision would cost one uncounted view, and the odds do not merit a new dependency.
 */
function mint(): string {
  const random = Math.random().toString(36).slice(2, 12);
  return `rn-${Date.now().toString(36)}-${random}`;
}

const sessionId = mint();

export function getSessionId(): string {
  return sessionId;
}
