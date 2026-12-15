import { useState } from 'preact/hooks';
import type { Task } from '../../src/shared/types';
import { presetTime, type PresetId } from '../../src/shared/presets';
import { formatDue } from '../../src/shared/relative';
import { formatWhen } from '../format';
import { CHIP_LABELS, textPreview } from './PostponeChips';

type Props = {
  task: Task; presets: PresetId[]; now: Date; tz: string;
  onPick: (to: PresetId | { text: string }) => void; onDrop: () => void; onGive: () => void; onClose: () => void;
};

export function PostponeSheet({ task, presets, now, tz, onPick, onDrop, onGive, onClose }: Props) {
  const [text, setText] = useState('');
  const due = formatDue(task.dueAt, task.allDay, now, tz);
  const preview = textPreview(text, now, tz);
  return (
    <>
      <div class="sheet-backdrop" onClick={onClose} />
      <div class="sheet" role="dialog" aria-modal="true" aria-labelledby="sheet-title">
        <div class="grab" aria-hidden="true" />
        <div>
          <div class="muted small">Postpone</div>
          <h2 id="sheet-title">{task.title}</h2>
          {due.text && <div class="muted small">Due {due.text}</div>}
        </div>
        <div class="sheet-grid">
          {presets.map((p) => {
            const at = presetTime(p, now, tz);
            return (
              <button key={p} type="button" onClick={() => onPick(p)}>
                <b>{CHIP_LABELS[p]}</b><span>{at ? formatWhen(at.toISOString(), false, tz) : 'No date'}</span>
              </button>
            );
          })}
        </div>
        <form onSubmit={(e) => { e.preventDefault(); if (text.trim()) onPick({ text }); }} style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <label for="sheet-text" class="muted small">Or type when</label>
          <input id="sheet-text" value={text} placeholder="friday after work" enterkeyhint="done" onInput={(e) => setText((e.target as HTMLInputElement).value)} />
          {preview && <div class="chip-preview">{preview}</div>}
        </form>
        {task.postponeCount >= 6 && (
          <div class="nudge-box">
            <span>You've postponed this {task.postponeCount} times.</span>
            <span style={{ display: 'flex', gap: 12, fontWeight: 600 }}>
              <button type="button" class="linkish" onClick={onDrop}>Drop it</button>
              <button type="button" class="linkish" onClick={onGive}>Give to…</button>
            </span>
          </div>
        )}
      </div>
    </>
  );
}
