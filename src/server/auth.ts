import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import type { Context, MiddlewareHandler } from 'hono';
import { getCookie, setCookie } from 'hono/cookie';

export const COOKIE = 'tt_session';
const YEAR = 365 * 24 * 3600;
const WINDOW_MS = 15 * 60 * 1000;
const MAX_FAILS = 5;
const MAX_GLOBAL_FAILS = 50;

// The passcode's hash is part of the signature, so changing HOUSEHOLD_PASSCODE logs every device out.
const sign = (secret: string, passcode: string, issued: string) =>
  createHmac('sha256', secret).update(`${issued}.${createHash('sha256').update(passcode).digest('hex')}`).digest('hex');

function safeEqual(a: string, b: string) {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  return ab.length === bb.length && timingSafeEqual(ab, bb);
}

export function makeToken(secret: string, passcode: string, issuedAt = Date.now()): string {
  const issued = String(issuedAt);
  return `${issued}.${sign(secret, passcode, issued)}`;
}

export function verifyToken(secret: string, passcode: string, token: string | undefined, now = Date.now()): boolean {
  if (!token) return false;
  const [issued, mac] = token.split('.');
  if (!issued || !mac || !/^\d+$/.test(issued)) return false;
  if (now - Number(issued) > YEAR * 1000) return false;
  return safeEqual(mac, sign(secret, passcode, issued));
}

export function clientIp(c: Context): string {
  return c.req.header('fly-client-ip') ?? c.req.header('x-forwarded-for')?.split(',')[0].trim() ?? 'local';
}

/** IPv4 as-is; IPv6 by its /64 prefix, since one household or attacker usually holds a whole /64. */
export function limiterKey(ip: string): string {
  if (!ip.includes(':')) return ip;
  const [head, tail = ''] = ip.toLowerCase().split('::');
  const h = head ? head.split(':') : [];
  const t = tail ? tail.split(':') : [];
  const full = ip.includes('::') ? [...h, ...Array(8 - h.length - t.length).fill('0'), ...t] : h;
  return full.slice(0, 4).map((g) => g.replace(/^0+(?=.)/, '')).join(':') + '::/64';
}

/** In-memory failed-login limiter: MAX_FAILS per address, MAX_GLOBAL_FAILS overall, per window. */
export function createLimiter() {
  const fails = new Map<string, number[]>();
  let global: number[] = [];
  const recent = (list: number[], now: number) => list.filter((t) => now - t < WINDOW_MS);
  return {
    blocked(ip: string, now = Date.now()) {
      global = recent(global, now);
      const key = limiterKey(ip);
      const list = recent(fails.get(key) ?? [], now);
      if (list.length) fails.set(key, list);
      else fails.delete(key);
      return list.length >= MAX_FAILS || global.length >= MAX_GLOBAL_FAILS;
    },
    fail(ip: string, now = Date.now()) {
      const key = limiterKey(ip);
      fails.set(key, [...(fails.get(key) ?? []), now]);
      global.push(now);
      if (fails.size > 10000) for (const [k, v] of fails) if (!recent(v, now).length) fails.delete(k);
    },
    size: () => fails.size,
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
    setCookie(c, COOKIE, makeToken(cfg.secret, cfg.passcode), {
      httpOnly: true, sameSite: 'Lax', path: '/', maxAge: YEAR, secure: cfg.secure ?? false,
    });
    return c.body(null, 204);
  };
}

export function requireSession(secret: string, passcode: string): MiddlewareHandler {
  return async (c, next) => {
    if (!verifyToken(secret, passcode, getCookie(c, COOKIE))) return c.json({ error: 'unauthorized' }, 401);
    await next();
  };
}
