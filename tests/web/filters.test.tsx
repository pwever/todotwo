// @vitest-environment happy-dom
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, fireEvent, screen, cleanup } from '@testing-library/preact';
import { TaskRow } from '../../web/components/TaskRow';
import { AppContext } from '../../web/context';
import { parseHash, buildHash } from '../../web/route';
import type { Task } from '../../src/shared/types';

const now = new Date('2026-12-14T23:00:00Z');
const tz = 'America/Los_Angeles';
const jo = { id: 3, name: 'Jo', color: '#8A4B12', email: null };
const task: Task = {
  id: 5, title: 'Book flights', rawInput: 'Book flights tonight #travel @Jo', dueAt: '2026-12-15T04:00:00.000Z', allDay: false,
  recur: null, assignee: jo, tags: [{ id: 1, name: 'travel', bg: '#eee', fg: '#333' }], postponeCount: 0, doneAt: null,
};

afterEach(() => cleanup());

describe('row chips filter the list', () => {
  function setup() {
    const filterTag = vi.fn(); const filterPerson = vi.fn();
    render(
      <AppContext.Provider value={{ people: [jo], presets: null, filterTag, filterPerson }}>
        <ul><TaskRow task={task} now={now} tz={tz} onChanged={() => {}} /></ul>
      </AppContext.Provider>,
    );
    return { filterTag, filterPerson };
  }
  it('clicking a tag filters by that tag', () => {
    const { filterTag } = setup();
    fireEvent.click(screen.getByRole('button', { name: 'Show only #travel' }));
    expect(filterTag).toHaveBeenCalledWith('travel');
  });
  it('clicking the assignee filters by that person', () => {
    const { filterPerson } = setup();
    fireEvent.click(screen.getByRole('button', { name: 'Show only Jo’s tasks' }));
    expect(filterPerson).toHaveBeenCalledWith(3);
  });
});

describe('hash routes carry filters', () => {
  it('parses view, tag and person', () => {
    expect(parseHash('#/upcoming?tag=travel&person=3')).toEqual({ view: 'upcoming', tag: 'travel', personId: 3 });
    expect(parseHash('')).toEqual({ view: 'now', tag: null, personId: null });
    expect(parseHash('#/bogus?person=x')).toEqual({ view: 'now', tag: null, personId: null });
  });
  it('builds hashes and round-trips', () => {
    expect(buildHash({ view: 'now', tag: null, personId: null })).toBe('#/now');
    const r = { view: 'someday' as const, tag: 'home stuff', personId: 2 };
    expect(parseHash(buildHash(r))).toEqual(r);
  });
});
