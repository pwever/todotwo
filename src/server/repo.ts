import type { DB } from './db';
import type { Person, Tag, Task, RecurRule } from '../shared/types';
import { parseEntry } from '../shared/parse';
import { nextSlotAfter } from '../shared/recur';

export const TAG_PALETTE: [string, string][] = [
  ['#E8EEF9', '#2A4A8C'], ['#F6E7EC', '#8A2C4A'], ['#EDEBE4', '#55524A'],
  ['#E6F2EC', '#246245'], ['#FBEFE2', '#8A4B12'], ['#EEE9F7', '#55338C'],
];

export class EmptyTitleError extends Error {
  constructor() { super('empty_title'); }
}

type Row = {
  id: number; title: string; raw_input: string; due_at: string | null; all_day: number;
  recur_rule: string | null; assignee_id: number | null; postpone_count: number; done_at: string | null;
  p_id: number | null; p_name: string | null; p_color: string | null; p_email: string | null;
};

export const TASK_SELECT = `
  SELECT t.*, p.id AS p_id, p.name AS p_name, p.color AS p_color, p.email AS p_email
  FROM tasks t LEFT JOIN people p ON p.id = t.assignee_id`;

function tagsFor(db: DB, ids: number[]): Map<number, Tag[]> {
  const out = new Map<number, Tag[]>();
  if (!ids.length) return out;
  const rows = db
    .prepare(`SELECT tt.task_id, g.id, g.name, g.bg, g.fg FROM task_tags tt JOIN tags g ON g.id = tt.tag_id
              WHERE tt.task_id IN (${ids.map(() => '?').join(',')}) ORDER BY tt.rowid`)
    .all(...ids) as (Tag & { task_id: number })[];
  for (const { task_id, ...tag } of rows) {
    if (!out.has(task_id)) out.set(task_id, []);
    out.get(task_id)!.push(tag);
  }
  return out;
}

export function hydrate(db: DB, rows: Row[]): Task[] {
  const tags = tagsFor(db, rows.map((r) => r.id));
  return rows.map((r) => ({
    id: r.id,
    title: r.title,
    rawInput: r.raw_input,
    dueAt: r.due_at,
    allDay: !!r.all_day,
    recur: r.recur_rule ? (JSON.parse(r.recur_rule) as RecurRule) : null,
    assignee: r.p_id ? { id: r.p_id, name: r.p_name!, color: r.p_color!, email: r.p_email } : null,
    tags: tags.get(r.id) ?? [],
    postponeCount: r.postpone_count,
    doneAt: r.done_at,
  }));
}

export function getTask(db: DB, id: number): Task | null {
  const row = db.prepare(`${TASK_SELECT} WHERE t.id = ?`).get(id) as Row | undefined;
  return row ? hydrate(db, [row])[0] : null;
}

function ensureTag(db: DB, name: string): number {
  const found = db.prepare('SELECT id FROM tags WHERE name = ?').get(name) as { id: number } | undefined;
  if (found) return found.id;
  const n = (db.prepare('SELECT COUNT(*) AS n FROM tags').get() as { n: number }).n;
  const [bg, fg] = TAG_PALETTE[n % TAG_PALETTE.length];
  return Number(db.prepare('INSERT INTO tags (name, bg, fg) VALUES (?, ?, ?)').run(name, bg, fg).lastInsertRowid);
}

function setTags(db: DB, taskId: number, names: string[]) {
  db.prepare('DELETE FROM task_tags WHERE task_id = ?').run(taskId);
  const ins = db.prepare('INSERT OR IGNORE INTO task_tags (task_id, tag_id) VALUES (?, ?)');
  for (const n of names) ins.run(taskId, ensureTag(db, n));
}

function findPerson(db: DB, name: string): Person | null {
  return (db.prepare('SELECT * FROM people WHERE name = ? COLLATE NOCASE').get(name) as Person | undefined) ?? null;
}

export function createTask(db: DB, input: string, now: Date, tz: string): { task: Task; unknownPerson: string | null } {
  const p = parseEntry(input, now, tz);
  if (!p.title) throw new EmptyTitleError();
  const person = p.assignee ? findPerson(db, p.assignee) : null;
  const ts = now.toISOString();
  const id = db.transaction(() => {
    const id = Number(
      db.prepare(`INSERT INTO tasks (title, raw_input, due_at, all_day, recur_rule, assignee_id, created_at, updated_at)
                  VALUES (?, ?, ?, ?, ?, ?, ?, ?)`)
        .run(p.title, input, p.dueAt, p.allDay ? 1 : 0, p.recur ? JSON.stringify(p.recur) : null, person?.id ?? null, ts, ts)
        .lastInsertRowid,
    );
    setTags(db, id, p.tags);
    return id;
  })();
  return { task: getTask(db, id)!, unknownPerson: p.assignee && !person ? p.assignee : null };
}

/** Re-parses the input. Tags/assignee/date only change when the new input names them. */
export function updateTask(db: DB, id: number, input: string, now: Date, tz: string): Task | null {
  const existing = getTask(db, id);
  if (!existing) return null;
  const p = parseEntry(input, now, tz);
  if (!p.title) throw new EmptyTitleError();
  const person = p.assignee ? findPerson(db, p.assignee) : null;
  // Only re-date when the date words themselves changed: the stored raw text still says
  // "tomorrow" after a postpone, and re-reading it days later would silently move the task.
  const dateWords = (tokens: typeof p.tokens) =>
    tokens.filter((t) => t.kind === 'date' || t.kind === 'recur').map((t) => t.text.toLowerCase().trim()).join('|');
  const hasDate = dateWords(p.tokens) !== '' && dateWords(p.tokens) !== dateWords(parseEntry(existing.rawInput, now, tz).tokens);
  db.transaction(() => {
    db.prepare(`UPDATE tasks SET title = ?, raw_input = ?, due_at = ?, all_day = ?, recur_rule = ?, assignee_id = ?, updated_at = ? WHERE id = ?`).run(
      p.title, input,
      hasDate ? p.dueAt : existing.dueAt,
      hasDate ? (p.allDay ? 1 : 0) : existing.allDay ? 1 : 0,
      hasDate ? (p.recur ? JSON.stringify(p.recur) : null) : existing.recur ? JSON.stringify(existing.recur) : null,
      p.assignee ? person?.id ?? existing.assignee?.id ?? null : existing.assignee?.id ?? null,
      now.toISOString(), id,
    );
    if (p.tags.length) setTags(db, id, p.tags);
  })();
  return getTask(db, id);
}

export function setAssignee(db: DB, id: number, personId: number | null): Task | null {
  const r = db.prepare('UPDATE tasks SET assignee_id = ?, updated_at = ? WHERE id = ?').run(personId, new Date().toISOString(), id);
  return r.changes ? getTask(db, id) : null;
}

export function postponeTask(db: DB, id: number, to: Date | null, allDay = false): Task | null {
  const r = db
    .prepare('UPDATE tasks SET due_at = ?, all_day = ?, postpone_count = postpone_count + (CASE WHEN due_at IS NULL THEN 0 ELSE 1 END), updated_at = ? WHERE id = ? AND done_at IS NULL')
    .run(to ? to.toISOString() : null, allDay && to ? 1 : 0, new Date().toISOString(), id);
  return r.changes ? getTask(db, id) : null;
}

export function completeTask(db: DB, id: number, now: Date, tz: string): Task | null {
  const t = getTask(db, id);
  if (!t) return null;
  if (t.doneAt) return t;
  db.transaction(() => {
    db.prepare('UPDATE tasks SET done_at = ?, updated_at = ? WHERE id = ?').run(now.toISOString(), now.toISOString(), id);
    if (t.recur && t.dueAt) {
      const due = new Date(t.dueAt);
      const after = due.getTime() > now.getTime() ? due : now;
      const next = nextSlotAfter(t.recur, due, after, tz).toISOString();
      const ts = now.toISOString();
      const nid = Number(
        db.prepare(`INSERT INTO tasks (title, raw_input, due_at, all_day, recur_rule, assignee_id, spawned_from, created_at, updated_at)
                    SELECT title, raw_input, ?, all_day, recur_rule, assignee_id, id, ?, ? FROM tasks WHERE id = ?`)
          .run(next, ts, ts, id).lastInsertRowid,
      );
      db.prepare('INSERT INTO task_tags (task_id, tag_id) SELECT ?, tag_id FROM task_tags WHERE task_id = ?').run(nid, id);
    }
  })();
  return getTask(db, id);
}

export function uncompleteTask(db: DB, id: number): Task | null {
  if (!getTask(db, id)) return null;
  db.transaction(() => {
    db.prepare('UPDATE tasks SET done_at = NULL, updated_at = ? WHERE id = ?').run(new Date().toISOString(), id);
    db.prepare('DELETE FROM tasks WHERE spawned_from = ? AND done_at IS NULL').run(id);
  })();
  return getTask(db, id);
}

export function deleteTask(db: DB, id: number): boolean {
  return db.prepare('DELETE FROM tasks WHERE id = ?').run(id).changes > 0;
}

export function listPeople(db: DB): Person[] {
  return db.prepare('SELECT * FROM people ORDER BY name').all() as Person[];
}

export function createPerson(db: DB, name: string, color: string, email: string | null = null): Person {
  const id = Number(db.prepare('INSERT INTO people (name, color, email) VALUES (?, ?, ?)').run(name.trim(), color, email).lastInsertRowid);
  return db.prepare('SELECT * FROM people WHERE id = ?').get(id) as Person;
}

export function updatePerson(db: DB, id: number, patch: Partial<Omit<Person, 'id'>>): Person | null {
  const cur = db.prepare('SELECT * FROM people WHERE id = ?').get(id) as Person | undefined;
  if (!cur) return null;
  const next = { ...cur, ...patch };
  db.prepare('UPDATE people SET name = ?, color = ?, email = ? WHERE id = ?').run(next.name, next.color, next.email, id);
  return next;
}

export function deletePerson(db: DB, id: number): boolean {
  return db.prepare('DELETE FROM people WHERE id = ?').run(id).changes > 0;
}
