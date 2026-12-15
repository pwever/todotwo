import { describe, it, expect, beforeEach } from 'vitest';
import { openDb } from '../../src/server/db';
import { createApp } from '../../src/server/app';
import * as repo from '../../src/server/repo';

const tz = 'America/Los_Angeles';
const now = new Date('2026-12-14T23:00:00Z');
let db: ReturnType<typeof openDb>;
let app: ReturnType<typeof createApp>;
let cookie = '';

const req = (path: string, init: RequestInit & { json?: unknown } = {}) => {
  const headers = new Headers(init.headers);
  if (cookie) headers.set('cookie', cookie);
  if (init.json !== undefined) { headers.set('content-type', 'application/json'); init.body = JSON.stringify(init.json); }
  return app.request(path, { ...init, headers });
};

beforeEach(async () => {
  db = openDb(':memory:');
  app = createApp(db, { passcode: 'letmein', secret: 's3cret', tz, now: () => now });
  cookie = '';
  const r = await req('/api/login', { method: 'POST', json: { passcode: 'letmein' } });
  cookie = (r.headers.get('set-cookie') ?? '').split(';')[0];
});

describe('auth', () => {
  it('needs the cookie', async () => {
    cookie = '';
    expect((await req('/api/tasks?view=now')).status).toBe(401);
  });
  it('sets an httpOnly cookie on the right passcode', async () => {
    cookie = '';
    const r = await req('/api/login', { method: 'POST', json: { passcode: 'letmein' } });
    expect(r.status).toBe(204);
    expect(r.headers.get('set-cookie')).toMatch(/tt_session=.+HttpOnly/i);
  });
  it('rejects wrong passcodes and rate limits the 6th', async () => {
    cookie = '';
    const h = { 'x-forwarded-for': '9.9.9.9' };
    for (let i = 0; i < 5; i++) expect((await req('/api/login', { method: 'POST', headers: h, json: { passcode: 'nope' } })).status).toBe(401);
    expect((await req('/api/login', { method: 'POST', headers: h, json: { passcode: 'nope' } })).status).toBe(429);
  });
  it('rejects a forged cookie', async () => {
    cookie = 'tt_session=12345.deadbeef';
    expect((await req('/api/tasks?view=now')).status).toBe(401);
  });
});

describe('tasks', () => {
  it('create then list in now', async () => {
    const r = await req('/api/tasks', { method: 'POST', json: { input: 'Pay bill tonight #finance' } });
    expect(r.status).toBe(201);
    const { task } = await r.json();
    const list = await (await req('/api/tasks?view=now')).json();
    expect(list.tasks.map((t: { id: number }) => t.id)).toEqual([task.id]);
    expect(list.hidden).toEqual({ upcomingWeek: 0, someday: 0 });
  });
  it('empty title is 400', async () => {
    const r = await req('/api/tasks', { method: 'POST', json: { input: '#home' } });
    expect(r.status).toBe(400);
    expect(await r.json()).toEqual({ error: 'empty_title' });
  });
  it('unknown person is reported', async () => {
    const r = await req('/api/tasks', { method: 'POST', json: { input: 'Call @Mia' } });
    expect((await r.json()).unknownPerson).toBe('Mia');
  });
  it('postpone by preset and by text', async () => {
    const { task } = await (await req('/api/tasks', { method: 'POST', json: { input: 'Water plants tonight' } })).json();
    const a = await req(`/api/tasks/${task.id}/postpone`, { method: 'POST', json: { preset: 'tomorrow' } });
    expect(a.status).toBe(200);
    const ta = (await a.json()).task;
    expect(ta.dueAt).toBe('2026-12-15T17:00:00.000Z');
    expect(ta.postponeCount).toBe(1);
    const b = await req(`/api/tasks/${task.id}/postpone`, { method: 'POST', json: { text: 'friday 5:30pm' } });
    expect((await b.json()).task.dueAt).toBe('2026-12-19T01:30:00.000Z');
    const c = await req(`/api/tasks/${task.id}/postpone`, { method: 'POST', json: { text: 'banana' } });
    expect(c.status).toBe(400);
    expect(await c.json()).toEqual({ error: 'unparsed' });
  });
  it('acting on a deleted task is 404', async () => {
    const { task } = await (await req('/api/tasks', { method: 'POST', json: { input: 'Gone' } })).json();
    expect((await req(`/api/tasks/${task.id}`, { method: 'DELETE' })).status).toBe(204);
    expect((await req(`/api/tasks/${task.id}/postpone`, { method: 'POST', json: { preset: 'tomorrow' } })).status).toBe(404);
    expect((await req(`/api/tasks/${task.id}/done`, { method: 'POST' })).status).toBe(404);
    expect((await req(`/api/tasks/${task.id}`, { method: 'PATCH', json: { input: 'x' } })).status).toBe(404);
  });
  it('done then undone on a recurring task', async () => {
    const { task } = await (await req('/api/tasks', { method: 'POST', json: { input: 'Trash every Tue 7am' } })).json();
    expect((await (await req(`/api/tasks/${task.id}/done`, { method: 'POST' })).json()).task.doneAt).toBeTruthy();
    expect((await (await req('/api/tasks?view=upcoming')).json()).tasks).toHaveLength(1);
    expect((await (await req(`/api/tasks/${task.id}/undone`, { method: 'POST' })).json()).task.doneAt).toBeNull();
    expect((await (await req('/api/tasks?view=upcoming')).json()).tasks).toHaveLength(0);
  });
  it('patch assignee and person filter', async () => {
    const jo = repo.createPerson(db, 'Jo', '#8A4B12');
    const { task } = await (await req('/api/tasks', { method: 'POST', json: { input: 'Feed cat tonight' } })).json();
    const r = await req(`/api/tasks/${task.id}`, { method: 'PATCH', json: { assigneeId: jo.id } });
    expect((await r.json()).task.assignee.name).toBe('Jo');
    expect((await (await req(`/api/tasks?view=now&person=${jo.id}`)).json()).tasks).toHaveLength(1);
  });
  it('tag filter narrows the list and the hidden counts', async () => {
    for (const input of ['Book flights tonight #travel', 'Pack bags tonight #Travel', 'Pay bill tonight #finance', 'Renew passport #travel', 'Pick hotel in 3 days #travel'])
      await req('/api/tasks', { method: 'POST', json: { input } });
    const r = await (await req('/api/tasks?view=now&tag=travel')).json();
    expect(r.tasks.map((t: { title: string }) => t.title).sort()).toEqual(['Book flights', 'Pack bags']);
    expect(r.hidden).toEqual({ upcomingWeek: 1, someday: 1 });
    expect((await (await req('/api/tasks?view=now&tag=nope')).json()).tasks).toHaveLength(0);
  });
  it('bad view is 400', async () => {
    expect((await req('/api/tasks?view=weird')).status).toBe(400);
  });
});

describe('people and config', () => {
  it('crud', async () => {
    const r = await req('/api/people', { method: 'POST', json: { name: 'Mia', color: '#55338C' } });
    expect(r.status).toBe(201);
    const { person } = await r.json();
    expect((await (await req('/api/people')).json()).people.map((p: { name: string }) => p.name)).toEqual(['Mia']);
    expect((await (await req(`/api/people/${person.id}`, { method: 'PATCH', json: { email: 'm@example.com' } })).json()).person.email).toBe('m@example.com');
    expect((await req('/api/people', { method: 'POST', json: { name: 'mia', color: '#000000' } })).status).toBe(409);
    expect((await req(`/api/people/${person.id}`, { method: 'DELETE' })).status).toBe(204);
  });
  it('config', async () => {
    expect(await (await req('/api/config')).json()).toEqual({ tz, presets: ['tonight', 'tomorrow', 'weekend', 'nextWeek', 'month', 'someday'] });
  });
});

describe('review fixes', () => {
  it('a typed all-day postpone stays all-day', async () => {
    const { task } = await (await req('/api/tasks', { method: 'POST', json: { input: 'Mow lawn tonight' } })).json();
    const r = await (await req(`/api/tasks/${task.id}/postpone`, { method: 'POST', json: { text: 'friday' } })).json();
    expect(r.task.allDay).toBe(true);
    expect(r.task.dueAt).toBe('2026-12-18T08:00:00.000Z');
  });
});
