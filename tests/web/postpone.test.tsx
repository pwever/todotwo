// @vitest-environment happy-dom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, fireEvent, screen, waitFor, cleanup } from '@testing-library/preact';

vi.mock('../../web/api', () => ({
  postpone: vi.fn(), done: vi.fn(), undone: vi.fn(), remove: vi.fn(), patchTask: vi.fn(),
  ApiError: class ApiError extends Error { constructor(public status: number, public body: unknown) { super('api'); } },
}));
import * as api from '../../web/api';
import { TaskRow } from '../../web/components/TaskRow';
import { ToastHost } from '../../web/components/Toast';
import { KeyboardNav } from '../../web/components/KeyboardNav';
import type { Task } from '../../src/shared/types';

const now = new Date('2026-12-14T23:00:00Z');
const tz = 'America/Los_Angeles';
const task = (over: Partial<Task> = {}): Task => ({
  id: 5, title: 'Water the plants', rawInput: 'Water the plants tonight', dueAt: '2026-12-15T04:00:00.000Z', allDay: false,
  recur: null, assignee: null, tags: [], postponeCount: 0, doneAt: null, ...over,
});
const ApiError = api.ApiError as unknown as new (s: number, b: unknown) => Error;

function setup(t: Task = task(), onChanged = vi.fn()) {
  render(
    <>
      <KeyboardNav />
      <ul><TaskRow task={t} now={now} tz={tz} onChanged={onChanged} /></ul>
      <ToastHost />
    </>,
  );
  return { row: document.querySelector('.row') as HTMLElement, onChanged };
}

beforeEach(() => vi.clearAllMocks());
afterEach(() => cleanup());

describe('postpone', () => {
  it('hovering a row changes nothing in its layout', () => {
    const { row } = setup();
    const before = row.innerHTML;
    fireEvent.mouseEnter(row);
    expect(row.innerHTML).toBe(before);
    expect(screen.queryByRole('menu')).toBeNull();
  });

  it('the postpone button opens a menu; Tomorrow postpones', async () => {
    vi.mocked(api.postpone).mockResolvedValue(task());
    const { onChanged } = setup();
    fireEvent.click(screen.getByRole('button', { name: 'Postpone “Water the plants”' }));
    expect(screen.getByRole('menu', { name: 'Postpone to' })).toBeTruthy();
    expect(screen.getByRole('menuitem', { name: /^Tonight/ })).toBeTruthy();
    fireEvent.click(screen.getByRole('menuitem', { name: /^Tomorrow/ }));
    await waitFor(() => expect(onChanged).toHaveBeenCalled());
    expect(api.postpone).toHaveBeenCalledWith(5, 'tomorrow');
  });

  it('P on the focused row opens the menu; Escape closes it', () => {
    const { row } = setup();
    row.focus();
    fireEvent.keyDown(row, { key: 'p' });
    expect(screen.getByRole('menuitem', { name: /^Next week/ })).toBeTruthy();
    fireEvent.keyDown(screen.getByRole('menu'), { key: 'Escape' });
    expect(screen.queryByRole('menu')).toBeNull();
  });

  it('Type… previews and postpones by text', async () => {
    vi.mocked(api.postpone).mockResolvedValue(task());
    setup();
    fireEvent.click(screen.getByRole('button', { name: 'Postpone “Water the plants”' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Type…' }));
    const input = screen.getByLabelText('Type when') as HTMLInputElement;
    fireEvent.input(input, { target: { value: 'friday 5:30pm' } });
    expect(screen.getByText('→ Fri Dec 18, 5:30 PM')).toBeTruthy();
    fireEvent.submit(input.form!);
    await waitFor(() => expect(api.postpone).toHaveBeenCalledWith(5, { text: 'friday 5:30pm' }));
  });

  it('shows postpone count and the nudge', () => {
    cleanup();
    setup(task({ postponeCount: 3 }));
    expect(screen.getByText('↷ 3×')).toBeTruthy();
    cleanup();
    setup(task({ postponeCount: 6 }));
    expect(screen.getByText(/Postponed 6 times\./)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Drop it' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Give to…' })).toBeTruthy();
  });
});

describe('done and undo', () => {
  it('done shows an Undo toast', async () => {
    vi.mocked(api.done).mockResolvedValue(task({ doneAt: now.toISOString() }));
    vi.mocked(api.undone).mockResolvedValue(task());
    setup();
    fireEvent.click(screen.getByRole('button', { name: 'Mark “Water the plants” done' }));
    const undo = await screen.findByRole('button', { name: 'Undo' });
    fireEvent.click(undo);
    await waitFor(() => expect(api.undone).toHaveBeenCalledWith(5));
  });

  it('a 404 removes the row and says so', async () => {
    vi.mocked(api.done).mockRejectedValue(new ApiError(404, { error: 'not_found' }));
    const { onChanged } = setup();
    fireEvent.click(screen.getByRole('button', { name: 'Mark “Water the plants” done' }));
    expect(await screen.findByText('That task was already removed')).toBeTruthy();
    expect(onChanged).toHaveBeenCalled();
  });
});

describe('keyboard', () => {
  it('X marks the focused row done, E edits inline', async () => {
    vi.mocked(api.done).mockResolvedValue(task());
    vi.mocked(api.patchTask).mockResolvedValue(task());
    const { row } = setup();
    row.focus();
    fireEvent.keyDown(row, { key: 'x' });
    await waitFor(() => expect(api.done).toHaveBeenCalledWith(5));
    fireEvent.keyDown(row, { key: 'e' });
    const edit = screen.getByLabelText('Edit task') as HTMLInputElement;
    expect(edit.value).toBe('Water the plants tonight');
    fireEvent.input(edit, { target: { value: 'Water the plants tomorrow' } });
    fireEvent.submit(edit.form!);
    await waitFor(() => expect(api.patchTask).toHaveBeenCalledWith(5, { input: 'Water the plants tomorrow' }));
  });

  it('keys are ignored while typing in an input', () => {
    setup();
    const input = document.createElement('input');
    document.body.appendChild(input);
    input.focus();
    fireEvent.keyDown(input, { key: 'x' });
    expect(api.done).not.toHaveBeenCalled();
  });
});
