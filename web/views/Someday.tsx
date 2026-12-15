import { useContext, useState } from 'preact/hooks';
import type { Task } from '../../src/shared/types';
import { availablePresets } from '../../src/shared/presets';
import * as api from '../api';
import { AppContext } from '../context';
import { TaskRow } from '../components/TaskRow';
import { PostponeChips } from '../components/PostponeChips';
import { showToast } from '../components/Toast';

type Props = { tasks: Task[]; now: Date; tz: string; onChanged: () => void };

function DatePicker({ task, now, tz, onChanged }: { task: Task; now: Date; tz: string; onChanged: () => void }) {
  const ctx = useContext(AppContext);
  const [open, setOpen] = useState(false);
  const presets = (ctx.presets ?? availablePresets(now, tz)).filter((p) => p !== 'someday');
  if (!open) return <button type="button" class="chip add-date" onClick={() => setOpen(true)}>+ date</button>;
  return (
    <PostponeChips presets={presets} now={now} tz={tz} label="Give it a date"
      onPick={async (to) => {
        try { await api.postpone(task.id, to); } catch { showToast('Couldn’t set that date.'); }
        setOpen(false);
        onChanged();
      }} />
  );
}

export function SomedayView({ tasks, now, tz, onChanged }: Props) {
  const groups = new Map<string, Task[]>();
  for (const t of tasks) {
    const k = t.tags[0]?.name ?? '';
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k)!.push(t);
  }
  const keys = [...groups.keys()].sort((a, b) => (a === '' ? 1 : b === '' ? -1 : a.localeCompare(b)));
  return (
    <div class="view">
      <div class="card">
        {tasks.length === 0 && <p class="empty">No undated tasks.</p>}
        {keys.map((k) => {
          const first = groups.get(k)![0].tags[0];
          return (
            <section key={k || '_none'}>
              <h2 class="section tag" style={first ? { color: first.fg } : undefined}>{k || 'No tag'}</h2>
              <ul class="rows">
                {groups.get(k)!.map((t) => (
                  <TaskRow key={t.id} task={t} now={now} tz={tz} onChanged={onChanged}>
                    <DatePicker task={t} now={now} tz={tz} onChanged={onChanged} />
                  </TaskRow>
                ))}
              </ul>
            </section>
          );
        })}
      </div>
    </div>
  );
}
