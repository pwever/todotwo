/** Ordered schema migrations; index + 1 is the PRAGMA user_version after applying. */
export const MIGRATIONS: string[] = [
  `
  CREATE TABLE people (
    id INTEGER PRIMARY KEY,
    name TEXT NOT NULL UNIQUE COLLATE NOCASE,
    color TEXT NOT NULL,
    email TEXT
  );
  CREATE TABLE tasks (
    id INTEGER PRIMARY KEY,
    title TEXT NOT NULL,
    raw_input TEXT NOT NULL,
    due_at TEXT,
    all_day INTEGER NOT NULL DEFAULT 0,
    recur_rule TEXT,
    assignee_id INTEGER REFERENCES people(id) ON DELETE SET NULL,
    postpone_count INTEGER NOT NULL DEFAULT 0,
    done_at TEXT,
    spawned_from INTEGER,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  CREATE INDEX tasks_due ON tasks(done_at, due_at);
  CREATE TABLE tags (
    id INTEGER PRIMARY KEY,
    name TEXT NOT NULL UNIQUE,
    bg TEXT NOT NULL,
    fg TEXT NOT NULL
  );
  CREATE TABLE task_tags (
    task_id INTEGER NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
    tag_id INTEGER NOT NULL REFERENCES tags(id) ON DELETE CASCADE,
    PRIMARY KEY (task_id, tag_id)
  );
  `,
];
