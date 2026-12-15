import type { Task } from '../../src/shared/types';
import { dayDiff } from '../../src/shared/relative';
import { localParts } from '../../src/shared/time';
import { formatWhen } from '../format';
import { TaskRow } from '../components/TaskRow';

type Props = { tasks: Task[]; now: Date; tz: string; onChanged: () => void };

export function dayLabel(iso: string, now: Date, tz: string) {
  const d = dayDiff(now, new Date(iso), tz);
  if (d === 0) return 'Today';
  if (d === 1) return 'Tomorrow';
  return formatWhen(iso, true, tz);
}

export function UpcomingView({ tasks, now, tz, onChanged }: Props) {
  const groups: { key: string; label: string; tasks: Task[] }[] = [];
  for (const t of tasks) {
    if (!t.dueAt) continue;
    const p = localParts(new Date(t.dueAt), tz);
    const key = `${p.y}-${p.mo}-${p.d}`;
    let g = groups[groups.length - 1];
    if (!g || g.key !== key) groups.push((g = { key, label: dayLabel(t.dueAt, now, tz), tasks: [] }));
    g.tasks.push(t);
  }
  return (
    <div class="view">
      <div class="card">
        {groups.length === 0 && <p class="empty">Nothing scheduled after the next 24 hours.</p>}
        {groups.map((g) => (
          <section key={g.key}>
            <h2 class="day-head">{g.label}</h2>
            <ul class="rows">{g.tasks.map((t) => <TaskRow key={t.id} task={t} now={now} tz={tz} onChanged={onChanged} />)}</ul>
          </section>
        ))}
      </div>
    </div>
  );
}
