import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { Person, Task } from '../../src/shared/types';
import { parseEntry } from '../../src/shared/parse';
import { formatWhen, previewParts } from '../format';
import { buildHash, parseHash } from '../route';
import * as api from '../api';

type Added = { id: number; title: string; view: 'now' | 'upcoming' | 'someday'; when: string | null };
const VIEW_LABEL = { now: 'Now', upcoming: 'Upcoming', someday: 'Someday' } as const;
const DAY = 86400000;

/** Which tab a new task shows up in, matching the server's views. */
function landing(task: Pick<Task, 'id' | 'title' | 'dueAt' | 'allDay'>, now: Date, tz: string): Added {
  if (!task.dueAt) return { id: task.id, title: task.title, view: 'someday', when: null };
  const view = new Date(task.dueAt).getTime() < now.getTime() + DAY ? 'now' : 'upcoming';
  return { id: task.id, title: task.title, view, when: formatWhen(task.dueAt, task.allDay, tz) };
}

const AVATAR_COLORS = ['#2557D6', '#246245', '#8A4B12', '#55338C', '#8A2C4A', '#1B1B18'];

type Props = { people: Person[]; now: Date; tz: string; onAdded: () => void; inputRef?: { current: HTMLInputElement | null } };

export function EntryField({ people, now, tz, onAdded, inputRef }: Props) {
  const [value, setValue] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [pendingPerson, setPendingPerson] = useState<{ name: string; taskId: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const [added, setAdded] = useState<Added | null>(null);
  useEffect(() => {
    if (!added) return;
    const id = setTimeout(() => setAdded((a) => (a?.id === added.id ? null : a)), 6000);
    return () => clearTimeout(id);
  }, [added]);
  const mirror = useRef<HTMLDivElement>(null);
  const parsed = useMemo(() => (value.trim() ? parseEntry(value, now, tz) : null), [value, now.getTime(), tz]);

  const segments = useMemo(() => {
    if (!parsed) return [{ text: value, kind: null as string | null }];
    const out: { text: string; kind: string | null }[] = [];
    let pos = 0;
    for (const t of parsed.tokens) {
      if (t.start > pos) out.push({ text: value.slice(pos, t.start), kind: null });
      out.push({ text: t.text, kind: t.kind });
      pos = t.end;
    }
    out.push({ text: value.slice(pos), kind: null });
    return out;
  }, [parsed, value]);

  const known = parsed?.assignee ? people.some((p) => p.name.toLowerCase() === parsed.assignee!.toLowerCase()) : true;
  const preview = parsed ? previewParts(parsed, tz) : [];

  async function submit(e: Event) {
    e.preventDefault();
    if (!value.trim() || busy) return;
    setBusy(true);
    setError(null);
    try {
      const r = await api.addTask(value);
      setValue('');
      setAdded(landing(r.task, now, tz));
      setPendingPerson(r.unknownPerson ? { name: r.unknownPerson, taskId: r.task.id } : null);
      onAdded();
    } catch (err) {
      const code = err instanceof api.ApiError ? err.body?.error : null;
      setError(code === 'empty_title' ? 'The task needs a name, not just a date or tag.' : 'Couldn’t add that. Try again.');
    } finally {
      setBusy(false);
    }
  }

  async function addPendingPerson() {
    if (!pendingPerson) return;
    const color = AVATAR_COLORS[people.length % AVATAR_COLORS.length];
    const person = await api.addPerson(pendingPerson.name, color);
    await api.patchTask(pendingPerson.taskId, { assigneeId: person.id });
    setPendingPerson(null);
    onAdded();
  }

  return (
    <form class="entry" onSubmit={submit}>
      <label for="entry-input" class="sr-only">New task</label>
      <div class="entry-field">
        <div class="entry-mirror" ref={mirror} aria-hidden="true">
          {segments.map((s, i) =>
            s.kind ? <span key={i} data-token={s.kind} class={`tok tok-${s.kind}`}>{s.text}</span> : <span key={i}>{s.text}</span>,
          )}
        </div>
        <input
          id="entry-input" ref={inputRef} class="entry-input" autocomplete="off" autocapitalize="sentences" enterkeyhint="done"
          placeholder="Add a task… try “call grandma sunday 4pm #family @Sam”"
          value={value}
          onInput={(e) => { setValue((e.target as HTMLInputElement).value); setError(null); setAdded(null); }}
          onScroll={(e) => { if (mirror.current) mirror.current.scrollLeft = (e.target as HTMLInputElement).scrollLeft; }}
        />
        <button type="submit" class="entry-add" aria-label="Add task" disabled={busy}>
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M8 3v10M3 8h10" /></svg>
        </button>
      </div>
      <div class="entry-meta">
        <span data-testid="entry-preview" class="entry-preview">
          {preview.join(' · ')}
          {!known && parsed?.assignee ? ` (new person)` : ''}
        </span>
        <span class="entry-hint"><kbd>Enter</kbd> to add</span>
      </div>
      {error && <div role="alert" class="entry-error">{error}</div>}
      <div role="status" data-testid={added ? 'entry-added' : undefined} class={added ? 'entry-added' : 'sr-only'}>
        {added && (
          <>
            <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 8.5l3.2 3L13 4.5" /></svg>
            <span>Added “{added.title}” to <b>{VIEW_LABEL[added.view]}{added.when ? ` · ${added.when}` : ''}</b></span>
            {parseHash(location.hash).view !== added.view && (
              <a href={buildHash({ ...parseHash(location.hash), view: added.view })} onClick={() => setAdded(null)}>Show</a>
            )}
          </>
        )}
      </div>
      {pendingPerson && (
        <div class="entry-note">
          Nobody called {pendingPerson.name} yet.{' '}
          <button type="button" class="linkish" onClick={addPendingPerson}>Add {pendingPerson.name}?</button>
        </div>
      )}
    </form>
  );
}
