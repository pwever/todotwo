import type { Task } from '../../src/shared/types';
import * as api from '../api';
import { dayLabel } from './Upcoming';
import { formatClock } from '../../src/shared/relative';
import { localParts } from '../../src/shared/time';
import { Avatar } from '../components/Avatar';

type Props = { tasks: Task[]; now: Date; tz: string; onChanged: () => void };

export function DoneView({ tasks, now, tz, onChanged }: Props) {
  return (
    <div class="view">
      <div class="card">
        {tasks.length === 0 && <p class="empty">Nothing finished in the last two weeks.</p>}
        <ul class="rows">
          {tasks.map((t) => {
            const p = localParts(new Date(t.doneAt!), tz);
            return (
              <li key={t.id} class="row done">
                <span class="check done-check" aria-hidden="true">✓</span>
                <div class="row-main">
                  <span class="row-title" style={{ textDecoration: 'line-through', color: 'var(--muted)' }}>{t.title}</span>
                  <span class="muted small">{dayLabel(t.doneAt!, now, tz)} {formatClock(p.h, p.mi)}</span>
                </div>
                <div class="row-meta">
                  {t.assignee && <Avatar person={t.assignee} />}
                  <button type="button" class="chip" aria-label={`Undo “${t.title}”`}
                    onClick={async () => { await api.undone(t.id).catch(() => {}); onChanged(); }}>Undo</button>
                </div>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
