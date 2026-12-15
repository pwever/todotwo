import { describe, it, expect, beforeEach } from 'vitest';
import { openDb } from '../../src/server/db';
import * as repo from '../../src/server/repo';
import { listView, countHidden } from '../../src/server/views';

const tz = 'America/Los_Angeles';
const now = new Date('2026-12-14T23:00:00Z');
let db: ReturnType<typeof openDb>;
beforeEach(() => { db = openDb(':memory:'); });

describe('repo', () => {
  it('creates a task with tags coloured in first-use order', () => {
    const { task } = repo.createTask(db, 'Buy milk tomorrow #errands #home', now, tz);
    expect(task.title).toBe('Buy milk');
    expect(task.rawInput).toBe('Buy milk tomorrow #errands #home');
    expect(task.dueAt).toBe('2026-12-15T17:00:00.000Z');
    expect(task.tags.map((t) => [t.name, t.bg, t.fg])).toEqual([
      ['errands', '#E8EEF9', '#2A4A8C'], ['home', '#F6E7EC', '#8A2C4A'],
    ]);
    const again = repo.createTask(db, 'Sweep #home', now, tz).task;
    expect(again.tags[0].bg).toBe('#F6E7EC');
  });

  it('resolves @person case-insensitively, reports unknown ones', () => {
    const jo = repo.createPerson(db, 'Jo', '#8A4B12');
    const a = repo.createTask(db, 'Feed cat @jo', now, tz);
    expect(a.task.assignee?.id).toBe(jo.id);
    expect(a.unknownPerson).toBeNull();
    const b = repo.createTask(db, 'Call @Mia', now, tz);
    expect(b.task.assignee).toBeNull();
    expect(b.unknownPerson).toBe('Mia');
  });

  it('rejects an empty title', () => {
    expect(() => repo.createTask(db, '#home tomorrow', now, tz)).toThrow(repo.EmptyTitleError);
  });

  it('counts postpones', () => {
    const { task } = repo.createTask(db, 'Pay bill tonight', now, tz);
    repo.postponeTask(db, task.id, new Date('2026-12-16T17:00:00Z'));
    const t = repo.postponeTask(db, task.id, null)!;
    expect(t.postponeCount).toBe(2);
    expect(t.dueAt).toBeNull();
  });

  it('completing a recurring task spawns the next one; undo removes it', () => {
    const { task } = repo.createTask(db, 'Take out the trash every Tue 7am #home', now, tz);
    repo.completeTask(db, task.id, now, tz);
    const open = listView(db, 'upcoming', { now, tz });
    expect(open).toHaveLength(1);
    expect(open[0].dueAt).toBe('2026-12-22T15:00:00.000Z');
    expect(open[0].tags.map((t) => t.name)).toEqual(['home']);
    repo.uncompleteTask(db, task.id);
    expect(listView(db, 'upcoming', { now, tz })).toHaveLength(0);
    expect(listView(db, 'now', { now, tz }).map((t) => t.id)).toEqual([task.id]);
  });

  it('updateTask re-parses input', () => {
    const { task } = repo.createTask(db, 'Call Jason', now, tz);
    const t = repo.updateTask(db, task.id, 'Call Jason tomorrow #call', now, tz)!;
    expect(t.title).toBe('Call Jason');
    expect(t.dueAt).toBe('2026-12-15T17:00:00.000Z');
    expect(t.tags.map((x) => x.name)).toEqual(['call']);
  });

  it('mutators return null for missing ids', () => {
    expect(repo.updateTask(db, 999, 'x', now, tz)).toBeNull();
    expect(repo.postponeTask(db, 999, null)).toBeNull();
    expect(repo.completeTask(db, 999, now, tz)).toBeNull();
    expect(repo.uncompleteTask(db, 999)).toBeNull();
    expect(repo.deleteTask(db, 999)).toBe(false);
  });
});

describe('views', () => {
  it('now = late + next 24h; hides 25h and undated', () => {
    const late = repo.createTask(db, 'Late one', now, tz).task;
    repo.postponeTask(db, late.id, new Date('2026-12-12T18:00:00Z'));
    const soon = repo.createTask(db, 'Soon in 4 hours', now, tz).task;
    const allDayTomorrow = repo.createTask(db, 'All day Dec 15', now, tz).task;
    repo.createTask(db, 'Far in 25 hours', now, tz);
    repo.createTask(db, 'Undated', now, tz);
    expect(listView(db, 'now', { now, tz }).map((t) => t.id)).toEqual([late.id, soon.id, allDayTomorrow.id]);
    expect(countHidden(db, { now, tz })).toEqual({ upcomingWeek: 1, someday: 1 });
  });

  it('filters by person', () => {
    const sam = repo.createPerson(db, 'Sam', '#2557D6');
    const mine = repo.createTask(db, 'Mine tonight @Sam', now, tz).task;
    repo.createTask(db, 'Not mine tonight', now, tz);
    expect(listView(db, 'now', { now, tz, personId: sam.id }).map((t) => t.id)).toEqual([mine.id]);
  });

  it('someday sorts by first tag then created; done lists newest first', () => {
    const b = repo.createTask(db, 'B #zoo', now, tz).task;
    const a = repo.createTask(db, 'A #art', now, tz).task;
    const c = repo.createTask(db, 'C', now, tz).task;
    expect(listView(db, 'someday', { now, tz }).map((t) => t.id)).toEqual([a.id, b.id, c.id]);
    repo.completeTask(db, a.id, new Date('2026-12-14T20:00:00Z'), tz);
    repo.completeTask(db, b.id, new Date('2026-12-14T21:00:00Z'), tz);
    expect(listView(db, 'done', { now, tz }).map((t) => t.id)).toEqual([b.id, a.id]);
  });
});

describe('giving a date', () => {
  it('dating an undated task does not count as a postpone', () => {
    const { task } = repo.createTask(db, 'Someday thing', now, tz);
    expect(repo.postponeTask(db, task.id, new Date('2026-12-16T17:00:00Z'))!.postponeCount).toBe(0);
    expect(repo.postponeTask(db, task.id, new Date('2026-12-17T17:00:00Z'))!.postponeCount).toBe(1);
  });
});

describe('review fixes', () => {
  it('editing the title after a postpone keeps the postponed date', () => {
    const { task } = repo.createTask(db, 'Call mom tomorrow', now, tz);
    repo.postponeTask(db, task.id, new Date('2026-12-21T17:00:00Z'));
    const later = new Date('2026-12-16T23:00:00Z');
    const t = repo.updateTask(db, task.id, 'Call mum tomorrow', later, tz)!;
    expect(t.title).toBe('Call mum');
    expect(t.dueAt).toBe('2026-12-21T17:00:00.000Z');
    const t2 = repo.updateTask(db, task.id, 'Call mum friday 3pm', later, tz)!;
    expect(t2.dueAt).toBe('2026-12-18T23:00:00.000Z');
  });

  it('postponing one occurrence keeps the series time', () => {
    const { task } = repo.createTask(db, 'Vitamins every day 8am', now, tz); // Tue Dec 15 8:00
    repo.postponeTask(db, task.id, new Date('2026-12-16T04:00:00Z')); // tonight-ish: Dec 15 8 PM local
    repo.completeTask(db, task.id, new Date('2026-12-16T04:05:00Z'), tz);
    const next = listView(db, 'now', { now: new Date('2026-12-16T04:05:00Z'), tz });
    expect(next.map((t) => t.dueAt)).toEqual(['2026-12-16T16:00:00.000Z']); // Wed 8 AM local
  });

  it('weekly postponed to the weekend comes back on its weekday and time', () => {
    const { task } = repo.createTask(db, 'Bins every Fri 9am', now, tz); // Fri Dec 18 9:00
    repo.postponeTask(db, task.id, new Date('2026-12-19T18:00:00Z')); // Sat 10 AM
    repo.completeTask(db, task.id, new Date('2026-12-19T19:00:00Z'), tz);
    expect(listView(db, 'upcoming', { now: new Date('2026-12-19T19:00:00Z'), tz }).map((t) => t.dueAt)).toEqual(['2026-12-25T17:00:00.000Z']);
  });

  it('completing a long-overdue recurring task skips to the next future slot', () => {
    const { task } = repo.createTask(db, 'Trash every Tue 7am', now, tz);
    repo.postponeTask(db, task.id, new Date('2026-11-03T15:00:00Z'));
    const late = new Date('2026-12-15T20:00:00Z'); // Tue noon local
    repo.completeTask(db, task.id, late, tz);
    expect(listView(db, 'now', { now: late, tz })).toHaveLength(0);
    expect(listView(db, 'upcoming', { now: late, tz }).map((t) => t.dueAt)).toEqual(['2026-12-22T15:00:00.000Z']);
  });
});
