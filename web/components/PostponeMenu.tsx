import { useEffect, useRef, useState } from 'preact/hooks';
import { presetTime, type PresetId } from '../../src/shared/presets';
import { formatWhen } from '../format';
import { CHIP_LABELS, textPreview } from './PostponeChips';

type Props = {
  presets: PresetId[]; now: Date; tz: string;
  onPick: (to: PresetId | { text: string }) => void; onClose: () => void;
};

/** Compact popover anchored to a row's postpone button. Floats over the list, so rows never change height. */
export function PostponeMenu({ presets, now, tz, onPick, onClose }: Props) {
  const [typing, setTyping] = useState(false);
  const [text, setText] = useState('');
  const ref = useRef<HTMLDivElement>(null);
  const preview = textPreview(text, now, tz);

  useEffect(() => {
    if (!typing) (ref.current?.querySelector('[role="menuitem"]') as HTMLElement | null)?.focus();
  }, [typing]);

  // Open upward when there's no room below.
  const [up, setUp] = useState(false);
  useEffect(() => {
    const r = ref.current?.getBoundingClientRect();
    if (r && r.height && r.bottom > window.innerHeight - 8 && r.top - r.height > 60) setUp(true);
  }, []);

  useEffect(() => {
    const away = (e: PointerEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node) && !(e.target as Element).closest?.('.pp-btn')) onClose();
    };
    document.addEventListener('pointerdown', away);
    return () => document.removeEventListener('pointerdown', away);
  }, [onClose]);

  const onKeyDown = (e: KeyboardEvent) => {
    e.stopPropagation();
    if (e.key === 'Escape') { e.preventDefault(); typing ? setTyping(false) : onClose(); return; }
    if (typing || (e.key !== 'ArrowDown' && e.key !== 'ArrowUp')) return;
    e.preventDefault();
    const items = Array.from(ref.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? []);
    const i = items.indexOf(document.activeElement as HTMLElement);
    items[(i + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length]?.focus();
  };

  return (
    <div ref={ref} class={`pp-menu ${up ? 'up' : ''}`} role="menu" aria-label="Postpone to" onKeyDown={onKeyDown}>
      {typing ? (
        <form class="pp-type" onSubmit={(e) => { e.preventDefault(); if (text.trim()) onPick({ text }); }}>
          <label class="sr-only" for="pp-text">Type when</label>
          <input id="pp-text" autoFocus placeholder="e.g. friday 5pm" value={text}
            onInput={(e) => setText((e.target as HTMLInputElement).value)} />
          {preview && <span class="chip-preview">{preview}</span>}
        </form>
      ) : (
        <>
          {presets.map((p) => {
            const at = presetTime(p, now, tz);
            return (
              <button key={p} type="button" role="menuitem" class="pp-item" onClick={() => onPick(p)}>
                <span>{CHIP_LABELS[p]}</span>
                <span class="pp-hint">{at ? formatWhen(at.toISOString(), false, tz) : 'No date'}</span>
              </button>
            );
          })}
          <button type="button" role="menuitem" class="pp-item" onClick={() => setTyping(true)}>Type…</button>
        </>
      )}
    </div>
  );
}
