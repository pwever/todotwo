// @vitest-environment happy-dom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, fireEvent, screen, waitFor, cleanup } from '@testing-library/preact';

vi.mock('../../web/api', () => ({
  addTask: vi.fn(),
  addPerson: vi.fn(),
  patchTask: vi.fn(),
  ApiError: class ApiError extends Error { constructor(public status: number, public body: unknown) { super('api'); } },
}));
import * as api from '../../web/api';
import { EntryField } from '../../web/components/EntryField';

const now = new Date('2026-12-14T23:00:00Z');
const tz = 'America/Los_Angeles';
const people = [{ id: 3, name: 'Jo', color: '#8A4B12', email: null }];

beforeEach(() => vi.clearAllMocks());
afterEach(() => cleanup());

const type = (el: HTMLElement, value: string) => fireEvent.input(el, { target: { value } });

describe('EntryField', () => {
  it('shows tokens and a preview while typing', () => {
    render(<EntryField people={people} now={now} tz={tz} onAdded={() => {}} />);
    const input = screen.getByLabelText('New task');
    type(input, 'Take out the trash every Tue 7am #home @Jo');
    expect(document.querySelectorAll('[data-token]')).toHaveLength(3);
    const preview = screen.getByTestId('entry-preview').textContent!;
    expect(preview).toContain('Repeats');
    expect(preview).toContain('for Jo');
    expect(preview).toContain('Tue Dec 15, 7 AM');
  });

  it('Enter adds the raw text and clears the field', async () => {
    vi.mocked(api.addTask).mockResolvedValue({ task: { id: 1 } as never, unknownPerson: null });
    const onAdded = vi.fn();
    render(<EntryField people={people} now={now} tz={tz} onAdded={onAdded} />);
    const input = screen.getByLabelText('New task') as HTMLInputElement;
    type(input, 'Buy milk tomorrow');
    fireEvent.submit(input.form!);
    await waitFor(() => expect(onAdded).toHaveBeenCalled());
    expect(api.addTask).toHaveBeenCalledWith('Buy milk tomorrow');
    expect(input.value).toBe('');
  });

  it('keeps the text on a 400', async () => {
    vi.mocked(api.addTask).mockRejectedValue(new (api.ApiError as never as new (s: number, b: unknown) => Error)(400, { error: 'empty_title' }));
    render(<EntryField people={people} now={now} tz={tz} onAdded={() => {}} />);
    const input = screen.getByLabelText('New task') as HTMLInputElement;
    type(input, '#home');
    fireEvent.submit(input.form!);
    await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('needs a name'));
    expect(input.value).toBe('#home');
  });

  it('offers to add an unknown person', async () => {
    vi.mocked(api.addTask).mockResolvedValue({ task: { id: 7 } as never, unknownPerson: 'Mia' });
    vi.mocked(api.addPerson).mockResolvedValue({ id: 9, name: 'Mia', color: '#55338C', email: null });
    render(<EntryField people={people} now={now} tz={tz} onAdded={() => {}} />);
    const input = screen.getByLabelText('New task') as HTMLInputElement;
    type(input, 'Call @Mia');
    fireEvent.submit(input.form!);
    const btn = await screen.findByRole('button', { name: 'Add Mia?' });
    fireEvent.click(btn);
    await waitFor(() => expect(api.patchTask).toHaveBeenCalledWith(7, { assigneeId: 9 }));
  });
});
