// @vitest-environment happy-dom
import { it, expect, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/preact';
import { NowView } from '../../web/views/Now';
import type { Task } from '../../src/shared/types';

afterEach(() => cleanup());
const now = new Date('2026-12-14T23:00:00Z');
const tz = 'America/Los_Angeles';
const t = (id: number, title: string, dueAt: string | null, extra: Partial<Task> = {}): Task => ({
  id, title, rawInput: title, dueAt, allDay: false, recur: null, assignee: null, tags: [], postponeCount: 0, doneAt: null, ...extra,
});

it('renders Late above Next 24 hours with a footer', () => {
  render(
    <NowView
      tasks={[t(1, 'Renew car registration', '2026-12-13T18:00:00Z'), t(2, 'Book flights', '2026-12-15T03:00:00Z')]}
      hidden={{ upcomingWeek: 9, someday: 12 }}
      now={now} tz={tz} onChanged={() => {}}
    />,
  );
  const headings = screen.getAllByRole('heading').map((h) => h.textContent);
  expect(headings).toEqual(['Late · 1', 'Next 24 hours · 1']);
  const lateTime = screen.getByText('yesterday');
  expect(lateTime.className).toContain('late');
  expect(screen.getByText('in 4h').className).not.toContain('late');
  expect(screen.getByText('9 more this week · 12 in Someday')).toBeTruthy();
});

it('shows an empty state', () => {
  render(<NowView tasks={[]} hidden={{ upcomingWeek: 0, someday: 2 }} now={now} tz={tz} onChanged={() => {}} />);
  expect(screen.getByText('Nothing due. Nice.')).toBeTruthy();
});
