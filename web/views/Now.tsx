import type { Task } from '../../src/shared/types';
import { formatDue } from '../../src/shared/relative';
import { TaskRow } from '../components/TaskRow';
import type { Hidden } from '../api';

type Props = { tasks: Task[]; hidden: Hidden; now: Date; tz: string; onChanged: () => void };

export function TaskList({ tasks, now, tz, onChanged }: { tasks: Task[]; now: Date; tz: string; onChanged: () => void }) {
  return (
    <ul class="rows">
      {tasks.map((t) => <TaskRow key={t.id} task={t} now={now} tz={tz} onChanged={onChanged} />)}
    </ul>
  );
}

export function NowView({ tasks, hidden, now, tz, onChanged }: Props) {
  const late = tasks.filter((t) => formatDue(t.dueAt, t.allDay, now, tz).late);
  const next = tasks.filter((t) => !late.includes(t));
  const footer = [
    hidden.upcomingWeek ? `${hidden.upcomingWeek} more this week` : null,
    hidden.someday ? `${hidden.someday} in Someday` : null,
  ].filter(Boolean).join(' · ');
  return (
    <div class="view">
      <div class="card">
        {tasks.length === 0 && <p class="empty">Nothing due. Nice.</p>}
        {late.length > 0 && (
          <section>
            <h2 class="section late">Late · {late.length}</h2>
            <TaskList tasks={late} now={now} tz={tz} onChanged={onChanged} />
          </section>
        )}
        {next.length > 0 && (
          <section>
            <h2 class="section">Next 24 hours · {next.length}</h2>
            <TaskList tasks={next} now={now} tz={tz} onChanged={onChanged} />
          </section>
        )}
      </div>
      {footer && <p class="footer-note">{footer}</p>}
    </div>
  );
}
