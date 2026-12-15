import { createHmac, timingSafeEqual } from 'node:crypto';
import type { Context, MiddlewareHandler } from 'hono';
import { getCookie, setCookie } from 'hono/cookie';

export const COOKIE = 'tt_session';
const YEAR = 365 * 24 * 3600;
const WINDOW_MS = 15 * 60 * 1000;
const MAX_FAILS = 5;

const sign = (secret: string, issued: string) => createHmac('sha256', secret).update(issued).digest('hex');

function safeEqual(a: string, b: string) {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  return ab.length === bb.length && timingSafeEqual(ab, bb);
}

export function makeToken(secret: string, issuedAt = Date.now()): string {
  const issued = String(issuedAt);
  return `${issued}.${sign(secret, issued)}`;
}

export function verifyToken(secret: string, token: string | undefined, now = Date.now()): boolean {
  if (!token) return false;
  const [issued, mac] = token.split('.');
  if (!issued || !mac || !/^\d+$/.test(issued)) return false;
  if (now - Number(issued) > YEAR * 1000) return false;
  return safeEqual(mac, sign(secret, issued));
}

export function clientIp(c: Context): string {
  return c.req.header('fly-client-ip') ?? c.req.header('x-forwarded-for')?.split(',')[0].trim() ?? 'local';
}

/** In-memory failed-login limiter: more than MAX_FAILS per IP per window is refused. */
export function createLimiter() {
  const fails = new Map<string, number[]>();
  return {
    blocked(ip: string, now = Date.now()) {
      const list = (fails.get(ip) ?? []).filter((t) => now - t < WINDOW_MS);
      fails.set(ip, list);
      return list.length >= MAX_FAILS;
    },
    fail(ip: string, now = Date.now()) {
      fails.set(ip, [...(fails.get(ip) ?? []), now]);
    },
  };
}

export function loginHandler(cfg: { passcode: string; secret: string; secure?: boolean }) {
  const limiter = createLimiter();
  return async (c: Context) => {
    const ip = clientIp(c);
    if (limiter.blocked(ip)) return c.json({ error: 'too_many_attempts' }, 429);
    const body = (await c.req.json().catch(() => ({}))) as { passcode?: unknown };
    if (typeof body.passcode !== 'string' || !safeEqual(body.passcode, cfg.passcode)) {
      limiter.fail(ip);
      return c.json({ error: 'wrong_passcode' }, 401);
    }
    setCookie(c, COOKIE, makeToken(cfg.secret), {
      httpOnly: true, sameSite: 'Lax', path: '/', maxAge: YEAR, secure: cfg.secure ?? false,
    });
    return c.body(null, 204);
  };
}

export function requireSession(secret: string): MiddlewareHandler {
  return async (c, next) => {
    if (!verifyToken(secret, getCookie(c, COOKIE))) return c.json({ error: 'unauthorized' }, 401);
    await next();
  };
}
