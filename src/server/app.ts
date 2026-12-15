import { Hono } from 'hono';
import { serveStatic } from '@hono/node-server/serve-static';
import type { DB } from './db';
import * as repo from './repo';
import { listView, countHidden } from './views';
import { loginHandler, requireSession } from './auth';
import { parseEntry } from '../shared/parse';
import { presetTime, availablePresets, isPresetId } from '../shared/presets';
import type { ViewName } from '../shared/types';

export type AppConfig = { passcode: string; secret: string; tz: string; now?: () => Date; secureCookie?: boolean; staticRoot?: string };

const VIEWS: ViewName[] = ['now', 'upcoming', 'someday', 'done'];

export function createApp(db: DB, cfg: AppConfig) {
  const now = cfg.now ?? (() => new Date());
  const tz = cfg.tz;
  const app = new Hono();
  const id = (s: string) => (/^\d+$/.test(s) ? Number(s) : -1);
  const body = async <T>(c: { req: { json: () => Promise<unknown> } }) => ((await c.req.json().catch(() => ({}))) ?? {}) as T;

  app.get('/healthz', (c) => c.text('ok'));
  app.post('/api/login', loginHandler({ passcode: cfg.passcode, secret: cfg.secret, secure: cfg.secureCookie }));
  app.use('/api/*', requireSession(cfg.secret, cfg.passcode));

  app.onError((err, c) => {
    if (err instanceof repo.EmptyTitleError) return c.json({ error: 'empty_title' }, 400);
    if (/UNIQUE constraint failed: people/.test(err.message)) return c.json({ error: 'duplicate_name' }, 409);
    console.error(err);
    return c.json({ error: 'server_error' }, 500);
  });

  app.get('/api/config', (c) => c.json({ tz, presets: availablePresets(now(), tz) }));

  app.get('/api/tasks', (c) => {
    const view = (c.req.query('view') ?? 'now') as ViewName;
    if (!VIEWS.includes(view)) return c.json({ error: 'bad_view' }, 400);
    const p = c.req.query('person');
    const tag = c.req.query('tag')?.trim().slice(0, 64);
    const opts = { now: now(), tz, personId: p ? Number(p) || undefined : undefined, tag: tag || undefined };
    return c.json({ tasks: listView(db, view, opts), hidden: countHidden(db, opts) });
  });

  app.post('/api/tasks', async (c) => {
    const { input } = await body<{ input?: unknown }>(c);
    if (typeof input !== 'string') return c.json({ error: 'empty_title' }, 400);
    return c.json(repo.createTask(db, input, now(), tz), 201);
  });

  app.patch('/api/tasks/:id', async (c) => {
    const tid = id(c.req.param('id'));
    const b = await body<{ input?: unknown; assigneeId?: unknown }>(c);
    let task = repo.getTask(db, tid);
    if (!task) return c.json({ error: 'not_found' }, 404);
    if (typeof b.input === 'string') task = repo.updateTask(db, tid, b.input, now(), tz);
    if (b.assigneeId === null || typeof b.assigneeId === 'number') task = repo.setAssignee(db, tid, b.assigneeId);
    return task ? c.json({ task }) : c.json({ error: 'not_found' }, 404);
  });

  app.post('/api/tasks/:id/postpone', async (c) => {
    const tid = id(c.req.param('id'));
    if (!repo.getTask(db, tid)) return c.json({ error: 'not_found' }, 404);
    const b = await body<{ preset?: unknown; text?: unknown }>(c);
    let to: Date | null;
    let allDay = false;
    if (isPresetId(b.preset)) to = presetTime(b.preset, now(), tz);
    else if (typeof b.text === 'string') {
      const p = parseEntry(b.text, now(), tz);
      if (!p.dueAt) return c.json({ error: 'unparsed' }, 400);
      to = new Date(p.dueAt);
      allDay = p.allDay;
    } else return c.json({ error: 'bad_request' }, 400);
    const task = repo.postponeTask(db, tid, to, allDay);
    return task ? c.json({ task }) : c.json({ error: 'not_found' }, 404);
  });

  app.post('/api/tasks/:id/done', (c) => {
    const task = repo.completeTask(db, id(c.req.param('id')), now(), tz);
    return task ? c.json({ task }) : c.json({ error: 'not_found' }, 404);
  });
  app.post('/api/tasks/:id/undone', (c) => {
    const task = repo.uncompleteTask(db, id(c.req.param('id')));
    return task ? c.json({ task }) : c.json({ error: 'not_found' }, 404);
  });
  app.delete('/api/tasks/:id', (c) =>
    repo.deleteTask(db, id(c.req.param('id'))) ? c.body(null, 204) : c.json({ error: 'not_found' }, 404),
  );

  app.get('/api/people', (c) => c.json({ people: repo.listPeople(db) }));
  app.post('/api/people', async (c) => {
    const b = await body<{ name?: unknown; color?: unknown; email?: unknown }>(c);
    if (typeof b.name !== 'string' || !b.name.trim() || typeof b.color !== 'string') return c.json({ error: 'bad_request' }, 400);
    const person = repo.createPerson(db, b.name, b.color, typeof b.email === 'string' ? b.email : null);
    return c.json({ person }, 201);
  });
  app.patch('/api/people/:id', async (c) => {
    const b = await body<Record<string, unknown>>(c);
    const patch: Record<string, string | null> = {};
    for (const k of ['name', 'color', 'email']) if (typeof b[k] === 'string' || (k === 'email' && b[k] === null)) patch[k] = b[k] as string | null;
    const person = repo.updatePerson(db, id(c.req.param('id')), patch);
    return person ? c.json({ person }) : c.json({ error: 'not_found' }, 404);
  });
  app.delete('/api/people/:id', (c) =>
    repo.deletePerson(db, id(c.req.param('id'))) ? c.body(null, 204) : c.json({ error: 'not_found' }, 404),
  );

  app.all('/api/*', (c) => c.json({ error: 'not_found' }, 404));
  if (cfg.staticRoot) {
    const root = cfg.staticRoot;
    app.use('/*', serveStatic({ root }));
    app.get('*', serveStatic({ root, path: 'index.html' }));
  }
  return app;
}
