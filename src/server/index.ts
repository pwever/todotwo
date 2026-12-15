import { serve } from '@hono/node-server';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { openDb } from './db';
import { createApp } from './app';
import { DEFAULT_TZ } from '../shared/defaults';

const env = process.env;
const passcode = env.HOUSEHOLD_PASSCODE;
const secret = env.SESSION_SECRET;
if (!passcode || !secret) {
  console.error('HOUSEHOLD_PASSCODE and SESSION_SECRET must be set.');
  process.exit(1);
}
const tz = env.TZ_HOUSEHOLD || DEFAULT_TZ;
const db = openDb(env.DB_PATH || './data/todotwo.db');
const here = dirname(fileURLToPath(import.meta.url));
const staticRoot = env.STATIC_ROOT || resolve(here, '../../../web');

const app = createApp(db, { passcode, secret, tz, staticRoot, secureCookie: env.NODE_ENV === 'production' });
const port = Number(env.PORT || 8080);
serve({ fetch: app.fetch, port }, () => console.log(`TodoTwo listening on :${port} (tz ${tz})`));

export { db, tz };
