// @vitest-environment happy-dom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, fireEvent, screen, waitFor, cleanup } from '@testing-library/preact';

vi.mock('../../web/api', () => ({
  postpone: vi.fn(), done: vi.fn(), undone: vi.fn(), remove: vi.fn(), patchTask: vi.fn(),
  addPerson: vi.fn(), updatePerson: vi.fn(), deletePerson: vi.fn(),
  getTasks: vi.fn(), getPeople: vi.fn(), getConfig: vi.fn(), addTask: vi.fn(),
  setUnauthorizedHandler: vi.fn(),
  ApiError: class ApiError extends Error { constructor(public status: number, public body: unknown) { super('api'); } },
}));
import * as api from '../../web/api';
import { UpcomingView } from '../../web/views/Upcoming';
import { SomedayView } from '../../web/views/Someday';
import { DoneView } from '../../web/views/Done';
import { SettingsView } from '../../web/views/Settings';
import { App } from '../../web/App';
import type { Task } from '../../src/shared/types';

const now = new Date('2026-12-14T23:00:00Z');
const tz = 'America/Los_Angeles';
const t = (id: number, title: string, dueAt: string | null, extra: Partial<Task> = {}): Task => ({
  id, title, rawInput: title, dueAt, allDay: false, recur: null, assignee: null, tags: [], postponeCount: 0, doneAt: null, ...extra,
});
const tag = (id: number, name: string) => ({ id, name, bg: '#E8EEF9', fg: '#2A4A8C' });

beforeEach(() => vi.clearAllMocks());
afterEach(() => { cleanup(); location.hash = ''; });

describe('Upcoming', () => {
  it('groups under day headers', () => {
    render(<UpcomingView now={now} tz={tz} onChanged={() => {}} tasks={[
      t(1, 'A', '2026-12-16T00:00:00Z'), t(2, 'B', '2026-12-16T18:00:00Z'), t(3, 'C', '2026-12-17T01:00:00Z'),
    ]} />);
    expect(screen.getAllByRole('heading').map((h) => h.textContent)).toEqual(['Tomorrow', 'Wed Dec 16']);
  });
});

describe('Someday', () => {
  it('groups by first tag, No tag last, + date opens chips', async () => {
    vi.mocked(api.postpone).mockResolvedValue(t(1, 'x', null));
    render(<SomedayView now={now} tz={tz} onChanged={() => {}} tasks={[
      t(1, 'Clean garage', null, { tags: [tag(1, 'home')] }), t(2, 'Loose end', null), t(3, 'Science fair', null, { tags: [tag(2, 'school')] }),
    ]} />);
    expect(screen.getAllByRole('heading').map((h) => h.textContent)).toEqual(['home', 'school', 'No tag']);
    fireEvent.click(screen.getAllByRole('button', { name: '+ date' })[0]);
    fireEvent.click(screen.getByRole('button', { name: 'Tomorrow' }));
    await waitFor(() => expect(api.postpone).toHaveBeenCalledWith(1, 'tomorrow'));
  });
});

describe('Done', () => {
  it('lists newest first with undo', async () => {
    vi.mocked(api.undone).mockResolvedValue(t(1, 'x', null));
    render(<DoneView now={now} tz={tz} onChanged={() => {}} tasks={[
      t(2, 'Second', null, { doneAt: '2026-12-14T21:00:00Z' }), t(1, 'First', null, { doneAt: '2026-12-14T20:00:00Z' }),
    ]} />);
    const items = [...document.querySelectorAll('.row-title')].map((e) => e.textContent);
    expect(items).toEqual(['Second', 'First']);
    fireEvent.click(screen.getAllByRole('button', { name: /^Undo/ })[0]);
    await waitFor(() => expect(api.undone).toHaveBeenCalledWith(2));
  });
});

describe('Settings', () => {
  it('adds a person', async () => {
    vi.mocked(api.addPerson).mockResolvedValue({ id: 4, name: 'Mia', color: '#55338C', email: null });
    const onChanged = vi.fn();
    render(<SettingsView people={[{ id: 1, name: 'Sam', color: '#2557D6', email: null }]} onChanged={onChanged} />);
    expect(screen.getByDisplayValue('Sam')).toBeTruthy();
    fireEvent.input(screen.getByLabelText('Name'), { target: { value: 'Mia' } });
    fireEvent.click(screen.getByRole('button', { name: 'Colour #55338C' }));
    fireEvent.submit(screen.getByLabelText('Name').closest('form')!);
    await waitFor(() => expect(api.addPerson).toHaveBeenCalledWith('Mia', '#55338C', null));
    expect(onChanged).toHaveBeenCalled();
  });
});

describe('App person filter', () => {
  it('refetches with the person and keeps it across views', async () => {
    vi.mocked(api.getTasks).mockResolvedValue({ tasks: [], hidden: { upcomingWeek: 0, someday: 0 } });
    vi.mocked(api.getPeople).mockResolvedValue([{ id: 7, name: 'Sam', color: '#2557D6', email: null }]);
    vi.mocked(api.getConfig).mockResolvedValue({ tz, presets: ['tomorrow'] });
    render(<App />);
    const sam = await screen.findByRole('button', { name: 'Sam' });
    fireEvent.click(sam);
    await waitFor(() => expect(api.getTasks).toHaveBeenLastCalledWith('now', 7, null));
    expect(location.hash).toBe('#/now?person=7');
    const someday = screen.getByRole('link', { name: /Someday/ }) as HTMLAnchorElement;
    expect(someday.getAttribute('href')).toBe('#/someday?person=7');
    location.hash = someday.getAttribute('href')!;
    await waitFor(() => expect(api.getTasks).toHaveBeenLastCalledWith('someday', 7, null));
  });
  it('a tag filter from the URL shows a pill that clears it', async () => {
    location.hash = '#/now?tag=travel';
    vi.mocked(api.getTasks).mockResolvedValue({ tasks: [], hidden: { upcomingWeek: 0, someday: 0 } });
    vi.mocked(api.getPeople).mockResolvedValue([]);
    vi.mocked(api.getConfig).mockResolvedValue({ tz, presets: ['tomorrow'] });
    render(<App />);
    await waitFor(() => expect(api.getTasks).toHaveBeenLastCalledWith('now', null, 'travel'));
    fireEvent.click(screen.getByRole('button', { name: 'Clear #travel filter' }));
    await waitFor(() => expect(api.getTasks).toHaveBeenLastCalledWith('now', null, null));
    expect(location.hash).toBe('#/now');
  });
});
