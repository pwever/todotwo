import { serve } from '@hono/node-server';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { openDb } from './db';
import { createApp } from './app';
import { DEFAULT_TZ } from '../shared/defaults';
import { scheduleDigest } from './digest';
import { secureCookieFromEnv } from './env';

const env = process.env;
const passcode = env.HOUSEHOLD_PASSCODE;
const secret = env.SESSION_SECRET;
if (!passcode || !secret) {
  console.error('HOUSEHOLD_PASSCODE and SESSION_SECRET must be set.');
  process.exit(1);
}
if (passcode.length < 8) {
  console.error('HOUSEHOLD_PASSCODE must be at least 8 characters: the list may be reachable from the internet.');
  process.exit(1);
}
const tz = env.TZ_HOUSEHOLD || DEFAULT_TZ;
const db = openDb(env.DB_PATH || './data/todotwo.db');
const here = dirname(fileURLToPath(import.meta.url));
const staticRoot = env.STATIC_ROOT || resolve(here, '../web');

const app = createApp(db, { passcode, secret, tz, staticRoot, secureCookie: secureCookieFromEnv(env) });
const port = Number(env.PORT || 8080);
serve({ fetch: app.fetch, port }, () => console.log(`TodoTwo listening on :${port} (tz ${tz})`));

scheduleDigest(db, { tz, apiKey: env.RESEND_API_KEY, from: env.DIGEST_FROM, digestTo: env.DIGEST_TO, appUrl: env.APP_URL });

export { db, tz };
