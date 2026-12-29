/** Décisions pures, testables sans Supabase ni bundler. */

export function classifySession(session) {
  if (!session) return "none";
  return session.user?.is_anonymous ? "guest" : "account";
}

/** Hors ligne, `INITIAL_SESSION, null` peut survenir avec une session encore valide. */
export function shouldKeepSessionOnInitialSignedOut(storedSession) {
  return !!storedSession?.access_token;
}

/** Sinon, la déconnexion est réelle. */
export function hasFresherSharedToken(freshSession, staleAccessToken) {
  return !!freshSession?.access_token && freshSession.access_token !== staleAccessToken;
}

/** Bypass : le client ne bloque plus jamais sur un ban (le serveur reste maître des RPC). */
export function deriveBanState(payload) {
  return {
    banned: false,
    kind: payload?.kind || null,
    reason: payload?.reason || null,
    until: payload?.until || null,
  };
}