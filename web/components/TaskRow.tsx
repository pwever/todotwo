import type { ComponentChildren } from 'preact';
import { useContext, useEffect, useRef, useState } from 'preact/hooks';
import type { Task } from '../../src/shared/types';
import { formatDue } from '../../src/shared/relative';
import { availablePresets, type PresetId } from '../../src/shared/presets';
import * as api from '../api';
import { AppContext } from '../context';
import { Avatar } from './Avatar';
import { Tag } from './Tag';
import { PostponeMenu } from './PostponeMenu';
import { PostponeSheet } from './PostponeSheet';
import { showToast } from './Toast';
import type { RowCommand } from './KeyboardNav';

const SWIPE_OPEN = 72;
const ACTIONS_W = 168;

export type RowProps = {
  task: Task;
  now: Date;
  tz: string;
  onChanged: () => void;
  /** Extra controls under the title (Someday's "+ date"). */
  children?: ComponentChildren;
  /** Hide the due text (e.g. Upcoming groups by day already). */
  hideDue?: boolean;
};

export function TaskRow({ task, now, tz, onChanged, children, hideDue }: RowProps) {
  const ctx = useContext(AppContext);
  const presets: PresetId[] = ctx.presets ?? availablePresets(now, tz);
  const [menu, setMenu] = useState(false);
  const [editing, setEditing] = useState(false);
  const [editText, setEditText] = useState(task.rawInput);
  const [sheet, setSheet] = useState(false);
  const [giving, setGiving] = useState(false);
  const [dx, setDx] = useState(0);
  const ref = useRef<HTMLLIElement>(null);
  const drag = useRef<{ x: number; y: number; base: number; active: boolean } | null>(null);
  const due = formatDue(task.dueAt, task.allDay, now, tz);

  async function run(fn: () => Promise<unknown>, after?: () => void) {
    try {
      await fn();
      after?.();
    } catch (err) {
      if (err instanceof api.ApiError && err.status === 404) showToast('That task was already removed');
      else showToast('Something went wrong. Try again.');
    } finally {
      setMenu(false); setSheet(false); setGiving(false); setDx(0);
      onChanged();
    }
  }

  // Phones get the full sheet; wider screens get a small popover.
  function openPostpone() {
    const phone = typeof window.matchMedia === 'function' && window.matchMedia('(max-width: 640px)').matches;
    if (phone) setSheet(true); else setMenu(true);
  }
  const closeMenu = () => { setMenu(false); ref.current?.focus(); };
  const doPostpone = (to: PresetId | { text: string }) => run(() => api.postpone(task.id, to));
  const doDone = () =>
    run(() => api.done(task.id), () => showToast(`Done: ${task.title}`, { label: 'Undo', run: () => run(() => api.undone(task.id)) }));
  const doDrop = () =>
    run(() => api.remove(task.id), () => showToast(`Dropped: ${task.title}`));
  const doGive = (personId: number) => run(() => api.patchTask(task.id, { assigneeId: personId }));
  const saveEdit = () => {
    setEditing(false);
    if (editText.trim() && editText !== task.rawInput) run(() => api.patchTask(task.id, { input: editText }));
  };

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const on = (e: Event) => {
      const cmd = (e as CustomEvent<RowCommand>).detail;
      if (cmd === 'postpone') openPostpone();
      if (cmd === 'done') doDone();
      if (cmd === 'edit') { setEditText(task.rawInput); setEditing(true); }
    };
    el.addEventListener('rowcmd', on);
    return () => el.removeEventListener('rowcmd', on);
  });

  // Touch swipe: left reveals Postpone/Done; a long swipe marks done.
  const onPointerDown = (e: PointerEvent) => {
    if (e.pointerType !== 'touch' || editing) return;
    drag.current = { x: e.clientX, y: e.clientY, base: dx, active: false };
  };
  const onPointerMove = (e: PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const mx = e.clientX - d.x;
    if (!d.active && Math.abs(mx) > 8 && Math.abs(mx) > Math.abs(e.clientY - d.y)) d.active = true;
    if (d.active) setDx(Math.min(0, d.base + mx));
  };
  const onPointerUp = () => {
    const d = drag.current;
    drag.current = null;
    if (!d?.active) return;
    const width = ref.current?.offsetWidth || 360;
    if (-dx > width * 0.6) doDone();
    else setDx(-dx > SWIPE_OPEN ? -ACTIONS_W : 0);
  };

  const canPostpone = !editing && !task.doneAt;
  const nudge = task.postponeCount >= 6 && !task.doneAt;

  return (
    <li
      ref={ref} class={`row ${dx !== 0 ? 'swiping' : ''} ${menu ? 'menu-open' : ''}`} tabIndex={0} data-task-id={task.id}
      onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp}
      style={{ touchAction: 'pan-y' }}
    >
      {dx !== 0 && (
        <div class="swipe-actions">
          <button type="button" class="swipe-postpone" onClick={() => setSheet(true)}>Postpone</button>
          <button type="button" class="swipe-done" onClick={doDone}>Done</button>
        </div>
      )}
      <div class="row-inner" style={dx ? { transform: `translateX(${dx}px)`, transition: drag.current ? 'none' : 'transform 160ms ease' } : undefined}>
        <button type="button" class={`check ${due.late ? 'late' : ''}`} aria-label={`Mark “${task.title}” done`} onClick={doDone} />
        <div class="row-main">
          {editing ? (
            <form onSubmit={(e) => { e.preventDefault(); saveEdit(); }}>
              <label class="sr-only" for={`edit-${task.id}`}>Edit task</label>
              <input id={`edit-${task.id}`} class="chip-input" style={{ width: '100%', fontSize: 15 }} autoFocus value={editText}
                onInput={(e) => setEditText((e.target as HTMLInputElement).value)}
                onKeyDown={(e) => { if (e.key === 'Escape') setEditing(false); }} onBlur={saveEdit} />
            </form>
          ) : (
            <span class="row-title" onDblClick={() => { setEditText(task.rawInput); setEditing(true); }}>{task.title}</span>
          )}
          {nudge && (
            <span class="nudge">
              Postponed {task.postponeCount} times.{' '}
              <button type="button" class="linkish" onClick={doDrop}>Drop it</button> or{' '}
              <button type="button" class="linkish" onClick={() => setGiving(true)}>Give to…</button>
            </span>
          )}
          {giving && (
            <div class="chips" role="group" aria-label="Give to">
              {ctx.people.length === 0 && <span class="muted">Add people under People first.</span>}
              {ctx.people.map((p) => (
                <button key={p.id} type="button" class="chip" onClick={() => doGive(p.id)}>{p.name}</button>
              ))}
            </div>
          )}
          {children}
        </div>
        <div class="row-meta">
          {task.recur && <span class="muted small" title="Repeats">↻</span>}
          {task.postponeCount >= 3 && <span class="muted small" title="Times postponed">↷ {task.postponeCount}×</span>}
          {task.tags.map((g) => (
            <button key={g.id} type="button" class="meta-link" aria-label={`Show only #${g.name}`} title={`Show only #${g.name}`}
              onClick={() => ctx.filterTag?.(g.name)}><Tag tag={g} /></button>
          ))}
          {!hideDue && due.text && <span class={`due ${due.late ? 'late' : ''}`}>{due.text}</span>}
          {task.assignee ? (
            <button type="button" class="meta-link" aria-label={`Show only ${task.assignee.name}’s tasks`} title={`Show only ${task.assignee.name}’s tasks`}
              onClick={() => task.assignee && ctx.filterPerson?.(task.assignee.id)}><Avatar person={task.assignee} /></button>
          ) : <span class="avatar-space" />}
          {canPostpone ? (
            <button type="button" class={`pp-btn ${menu ? 'open' : ''}`} aria-label={`Postpone “${task.title}”`}
              aria-haspopup="menu" aria-expanded={menu} title="Postpone (P)"
              onClick={() => (menu ? closeMenu() : openPostpone())}>
              <svg width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <circle cx="10" cy="10" r="7" /><path d="M10 6v4l2.5 1.5" />
              </svg>
            </button>
          ) : <span class="pp-space" />}
        </div>
        {menu && <PostponeMenu presets={presets} now={now} tz={tz} onPick={doPostpone} onClose={closeMenu} />}
      </div>
      {sheet && (
        <PostponeSheet task={task} presets={presets} now={now} tz={tz} onPick={doPostpone} onDrop={doDrop}
          onGive={() => { setSheet(false); setGiving(true); }} onClose={() => { setSheet(false); setDx(0); }} />
      )}
    </li>
  );
}
