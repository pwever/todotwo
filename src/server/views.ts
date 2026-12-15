import type { DB } from './db';
import type { Task, ViewName } from '../shared/types';
import { TASK_SELECT, hydrate } from './repo';

export type ViewOpts = { now: Date; tz: string; personId?: number; tag?: string };
const DAY = 86400000;
const HAS_TAG = (idCol: string) =>
  `EXISTS (SELECT 1 FROM task_tags tt JOIN tags g ON g.id = tt.tag_id WHERE tt.task_id = ${idCol} AND lower(g.name) = lower(?))`;

export function listView(db: DB, view: ViewName, opts: ViewOpts): Task[] {
  const cutoff = new Date(opts.now.getTime() + DAY).toISOString();
  const params: unknown[] = [];
  let where: string;
  let order: string;
  switch (view) {
    case 'now':
      where = 't.done_at IS NULL AND t.due_at IS NOT NULL AND t.due_at < ?';
      params.push(cutoff);
      order = 't.due_at, t.id';
      break;
    case 'upcoming':
      where = 't.done_at IS NULL AND t.due_at >= ?';
      params.push(cutoff);
      order = 't.due_at, t.id';
      break;
    case 'someday':
      where = 't.done_at IS NULL AND t.due_at IS NULL';
      order = `(SELECT g.name FROM task_tags tt JOIN tags g ON g.id = tt.tag_id WHERE tt.task_id = t.id ORDER BY tt.rowid LIMIT 1) IS NULL,
               (SELECT g.name FROM task_tags tt JOIN tags g ON g.id = tt.tag_id WHERE tt.task_id = t.id ORDER BY tt.rowid LIMIT 1),
               t.created_at, t.id`;
      break;
    case 'done':
      where = 't.done_at IS NOT NULL AND t.done_at >= ?';
      params.push(new Date(opts.now.getTime() - 14 * DAY).toISOString());
      order = 't.done_at DESC, t.id DESC';
      break;
  }
  if (opts.personId) {
    where += ' AND t.assignee_id = ?';
    params.push(opts.personId);
  }
  if (opts.tag) {
    where += ` AND ${HAS_TAG('t.id')}`;
    params.push(opts.tag);
  }
  return hydrate(db, db.prepare(`${TASK_SELECT} WHERE ${where} ORDER BY ${order}`).all(...params) as never[]);
}

export function countHidden(db: DB, opts: ViewOpts): { upcomingWeek: number; someday: number } {
  const from = new Date(opts.now.getTime() + DAY).toISOString();
  const to = new Date(opts.now.getTime() + 7 * DAY).toISOString();
  const person = (opts.personId ? ' AND assignee_id = ?' : '') + (opts.tag ? ` AND ${HAS_TAG('tasks.id')}` : '');
  const pp: unknown[] = [...(opts.personId ? [opts.personId] : []), ...(opts.tag ? [opts.tag] : [])];
  const up = db.prepare(`SELECT COUNT(*) AS n FROM tasks WHERE done_at IS NULL AND due_at >= ? AND due_at < ?${person}`).get(from, to, ...pp) as { n: number };
  const sd = db.prepare(`SELECT COUNT(*) AS n FROM tasks WHERE done_at IS NULL AND due_at IS NULL${person}`).get(...pp) as { n: number };
  return { upcomingWeek: up.n, someday: sd.n };
}
