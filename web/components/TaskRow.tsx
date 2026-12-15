import type { ComponentChildren } from 'preact';
import type { Task } from '../../src/shared/types';
import { formatDue } from '../../src/shared/relative';
import { Avatar } from './Avatar';
import { Tag } from './Tag';

export type RowProps = {
  task: Task;
  now: Date;
  tz: string;
  onDone?: (t: Task) => void;
  children?: ComponentChildren;
  focused?: boolean;
  onFocusRow?: () => void;
};

export function RowBody({ task, now, tz, onDone, children }: RowProps) {
  const due = formatDue(task.dueAt, task.allDay, now, tz);
  return (
    <>
      <button class={`check ${due.late ? 'late' : ''}`} aria-label={`Mark “${task.title}” done`} onClick={() => onDone?.(task)} />
      <div class="row-main">
        <span class="row-title">{task.title}</span>
        {children}
      </div>
      <div class="row-meta">
        {task.recur && <span class="muted small" title="Repeats">↻</span>}
        {task.postponeCount >= 3 && <span class="muted small" title="Times postponed">↷ {task.postponeCount}×</span>}
        {task.tags.map((g) => <Tag key={g.id} tag={g} />)}
        {due.text && <span class={`due ${due.late ? 'late' : ''}`}>{due.text}</span>}
        {task.assignee ? <Avatar person={task.assignee} /> : <span class="avatar-space" />}
      </div>
    </>
  );
}

export function TaskRow(props: RowProps & { onChanged: () => void }) {
  return (
    <li class="row" data-task-id={props.task.id}>
      <RowBody {...props} />
    </li>
  );
}
