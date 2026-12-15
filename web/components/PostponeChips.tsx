import { useState } from 'preact/hooks';
import type { PresetId } from '../../src/shared/presets';
import { parseEntry } from '../../src/shared/parse';
import { formatWhen } from '../format';

export const CHIP_LABELS: Record<PresetId, string> = {
  tonight: 'Tonight', tomorrow: 'Tomorrow', weekend: 'Weekend', nextWeek: 'Next week', month: 'In a month', someday: 'Someday',
};

export function textPreview(text: string, now: Date, tz: string): string | null {
  if (!text.trim()) return null;
  const p = parseEntry(text, now, tz);
  return p.dueAt ? `→ ${formatWhen(p.dueAt, p.allDay, tz)}` : 'Not a date yet';
}

type Props = {
  presets: PresetId[]; now: Date; tz: string; label?: string;
  onPick: (to: PresetId | { text: string }) => void; startTyping?: boolean;
};

export function PostponeChips({ presets, now, tz, onPick, label = 'Postpone to', startTyping = false }: Props) {
  const [typing, setTyping] = useState(startTyping);
  const [text, setText] = useState('');
  const preview = textPreview(text, now, tz);
  if (typing) {
    return (
      <form class="chips" onSubmit={(e) => { e.preventDefault(); if (text.trim()) onPick({ text }); }}>
        <label class="sr-only" for="pp-text">Postpone to</label>
        <input id="pp-text" class="chip-input" autoFocus placeholder="e.g. friday 5pm" value={text}
          onInput={(e) => setText((e.target as HTMLInputElement).value)}
          onKeyDown={(e) => { if (e.key === 'Escape') setTyping(false); }} />
        {preview && <span class="chip-preview">{preview}</span>}
      </form>
    );
  }
  return (
    <div class="chips" role="group" aria-label={label}>
      <span class="muted">{label}</span>
      {presets.filter((p) => p !== 'someday').map((p) => (
        <button key={p} type="button" class="chip" onClick={() => onPick(p)}>{CHIP_LABELS[p]}</button>
      ))}
      <button type="button" class="chip" onClick={() => setTyping(true)}>Type…</button>
    </div>
  );
}
