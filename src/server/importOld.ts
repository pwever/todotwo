import Database from 'better-sqlite3';
import type { DB } from './db';
import { TAG_PALETTE } from './repo';

type OldTodo = { id: number; input: string | null; label: string; due_at: string | null; done: unknown; created_at: string | null; done_at: string | null };

/** Rails 3 stored UTC as "YYYY-MM-DD HH:MM:SS.ffffff". */
function utc(s: string | null): string | null {
  if (!s) return null;
  const d = new Date(s.replace(' ', 'T').replace(/(\.\d{3})\d*$/, '$1') + (/[zZ+]/.test(s) ? '' : 'Z'));
  return isNaN(d.getTime()) ? null : d.toISOString();
}
const isDone = (v: unknown) => v === 't' || v === 1 || v === true || v === 'true';

/** Copies tasks and tags from the 2011 Rails app's SQLite file. Safe to run twice. */
export function importOld(oldPath: string, db: DB): { imported: number; skipped: number } {
  const old = new Database(oldPath, { readonly: true, fileMustExist: true });
  try {
    const todos = old.prepare('SELECT id, input, label, due_at, done, created_at, done_at FROM todos ORDER BY id').all() as OldTodo[];
    const tagRows = old.prepare('SELECT tt.todo_id, t.label FROM tags_todos tt JOIN tags t ON t.id = tt.tag_id ORDER BY tt.rowid').all() as { todo_id: number; label: string }[];
    const tagsByTodo = new Map<number, string[]>();
    for (const r of tagRows) tagsByTodo.set(r.todo_id, [...(tagsByTodo.get(r.todo_id) ?? []), r.label.trim().toLowerCase()]);

    const exists = db.prepare('SELECT 1 FROM tasks WHERE raw_input = ? AND created_at = ?');
    const insert = db.prepare(`INSERT INTO tasks (title, raw_input, due_at, all_day, created_at, updated_at, done_at) VALUES (?, ?, ?, 0, ?, ?, ?)`);
    const findTag = db.prepare('SELECT id FROM tags WHERE name = ?');
    const countTags = db.prepare('SELECT COUNT(*) AS n FROM tags');
    const addTag = db.prepare('INSERT INTO tags (name, bg, fg) VALUES (?, ?, ?)');
    const link = db.prepare('INSERT OR IGNORE INTO task_tags (task_id, tag_id) VALUES (?, ?)');
    let imported = 0;
    let skipped = 0;
    db.transaction(() => {
      for (const t of todos) {
        const raw = t.input ?? t.label;
        const created = utc(t.created_at) ?? new Date(0).toISOString();
        if (exists.get(raw, created)) { skipped++; continue; }
        const done = isDone(t.done) ? utc(t.done_at) ?? created : null;
        const id = Number(insert.run(t.label.trim(), raw, utc(t.due_at), created, created, done).lastInsertRowid);
        for (const name of tagsByTodo.get(t.id) ?? []) {
          let tag = findTag.get(name) as { id: number } | undefined;
          if (!tag) {
            const [bg, fg] = TAG_PALETTE[(countTags.get() as { n: number }).n % TAG_PALETTE.length];
            tag = { id: Number(addTag.run(name, bg, fg).lastInsertRowid) };
          }
          link.run(id, tag.id);
        }
        imported++;
      }
    })();
    return { imported, skipped };
  } finally {
    old.close();
  }
}
