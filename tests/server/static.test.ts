import { it, expect, beforeAll } from 'vitest';
import { mkdtempSync, writeFileSync, copyFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import { openDb } from '../../src/server/db';
import { createApp } from '../../src/server/app';

let app: ReturnType<typeof createApp>;
beforeAll(() => {
  const dir = mkdtempSync(join(tmpdir(), 'tt-static-'));
  copyFileSync('web/public/manifest.webmanifest', join(dir, 'manifest.webmanifest'));
  writeFileSync(join(dir, 'index.html'), '<!doctype html><title>TodoTwo</title>');
  app = createApp(openDb(':memory:'), { passcode: 'p', secret: 's', tz: 'America/Los_Angeles', staticRoot: relative(process.cwd(), dir) });
});

it('serves the manifest', async () => {
  const r = await app.request('/manifest.webmanifest');
  expect(r.status).toBe(200);
  const m = JSON.parse(await r.text());
  expect(m.display).toBe('standalone');
  expect(m.theme_color).toBe('#F4F3EF');
  expect(m.icons.map((i: { sizes: string }) => i.sizes)).toEqual(['192x192', '512x512']);
});

it('falls back to index.html for deep links, not for /api', async () => {
  const r = await app.request('/some/deep/link');
  expect(r.status).toBe(200);
  expect(await r.text()).toContain('<title>TodoTwo</title>');
  expect((await app.request('/api/nope')).status).toBe(401);
});

it('healthz needs no session', async () => {
  expect((await app.request('/healthz')).status).toBe(200);
});
