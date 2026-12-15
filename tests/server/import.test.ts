import { it, expect } from 'vitest';
import Database from 'better-sqlite3';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openDb } from '../../src/server/db';
import { importOld } from '../../src/server/importOld';
import { listView } from '../../src/server/views';

function fixture() {
  const path = join(mkdtempSync(join(tmpdir(), 'tt-old-')), 'old.sqlite3');
  const o = new Database(path);
  o.exec(`CREATE TABLE todos (id INTEGER PRIMARY KEY, input varchar, label varchar, due_at datetime, done boolean DEFAULT 'f', created_at datetime, updated_at datetime, done_at datetime);
          CREATE TABLE tags (id INTEGER PRIMARY KEY, label varchar, color varchar, created_at datetime, updated_at datetime);
          CREATE TABLE tags_todos (tag_id integer, todo_id integer);`);
  o.prepare('INSERT INTO todos VALUES (?,?,?,?,?,?,?,?)').run(1, 'Take out the trash #home', 'Take out the trash', '2016-12-06 08:00:00.000000', 'f', '2016-11-30 03:44:56.875112', null, null);
  o.prepare('INSERT INTO todos VALUES (?,?,?,?,?,?,?,?)').run(2, 'Get TAP card #home #family', 'Get TAP card', null, 'f', '2016-11-30 03:43:17.182465', null, null);
  o.prepare('INSERT INTO todos VALUES (?,?,?,?,?,?,?,?)').run(3, 'Old done thing', 'Old done thing', null, 't', '2011-07-26 04:37:36.711826', null, '2011-07-27 10:00:00.000000');
  o.prepare('INSERT INTO tags VALUES (?,?,?,?,?)').run(1, 'home', '#e83249', null, null);
  o.prepare('INSERT INTO tags VALUES (?,?,?,?,?)').run(2, 'family', '#c33f05', null, null);
  o.exec('INSERT INTO tags_todos VALUES (1,1),(1,2),(2,2)');
  o.close();
  return path;
}

it('imports todos with tags, done state, UTC dates; second run is a no-op', () => {
  const db = openDb(':memory:');
  const path = fixture();
  expect(importOld(path, db)).toEqual({ imported: 3, skipped: 0 });
  const now = new Date('2026-12-14T23:00:00Z');
  const tz = 'America/Los_Angeles';
  const late = listView(db, 'now', { now, tz });
  expect(late.map((t) => [t.title, t.rawInput, t.dueAt, t.tags.map((g) => g.name)])).toEqual([
    ['Take out the trash', 'Take out the trash #home', '2016-12-06T08:00:00.000Z', ['home']],
  ]);
  expect(listView(db, 'someday', { now, tz })[0].tags.map((g) => g.name)).toEqual(['home', 'family']);
  const done = db.prepare('SELECT done_at FROM tasks WHERE title = ?').get('Old done thing') as { done_at: string };
  expect(done.done_at).toBe('2011-07-27T10:00:00.000Z');
  expect(importOld(path, db)).toEqual({ imported: 0, skipped: 3 });
});
