import { useEffect } from 'preact/hooks';

export type RowCommand = 'postpone' | 'done' | 'edit';
const CMDS: Record<string, RowCommand> = { p: 'postpone', x: 'done', e: 'edit' };

function isTyping(el: EventTarget | null) {
  const e = el as HTMLElement | null;
  return !!e && (e.tagName === 'INPUT' || e.tagName === 'TEXTAREA' || e.tagName === 'SELECT' || e.isContentEditable);
}

/** Desktop shortcuts: J/K move, X done, P postpone, E edit, N new, / focus entry. */
export function KeyboardNav() {
  useEffect(() => {
    function onKey(ev: KeyboardEvent) {
      if (ev.metaKey || ev.ctrlKey || ev.altKey || isTyping(ev.target)) return;
      const key = ev.key.toLowerCase();
      const rows = [...document.querySelectorAll<HTMLElement>('.row[data-task-id]')];
      const current = (document.activeElement as HTMLElement | null)?.closest<HTMLElement>('.row[data-task-id]') ?? null;
      if (key === 'j' || key === 'k') {
        const i = current ? rows.indexOf(current) : -1;
        const next = rows[Math.max(0, Math.min(rows.length - 1, i + (key === 'j' ? 1 : -1)))];
        next?.focus();
        ev.preventDefault();
      } else if (key === 'n' || key === '/') {
        document.getElementById('entry-input')?.focus();
        ev.preventDefault();
      } else if (CMDS[key] && current) {
        current.dispatchEvent(new CustomEvent('rowcmd', { detail: CMDS[key] }));
        ev.preventDefault();
      }
    }
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);
  return null;
}
