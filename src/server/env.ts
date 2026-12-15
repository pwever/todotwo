/** Secure (HTTPS-only) session cookie: on in production unless COOKIE_SECURE says otherwise. */
export function secureCookieFromEnv(env: Record<string, string | undefined>): boolean {
  const v = env.COOKIE_SECURE?.trim().toLowerCase();
  if (v === 'false' || v === '0' || v === 'no') return false;
  if (v === 'true' || v === '1' || v === 'yes') return true;
  return env.NODE_ENV === 'production';
}
