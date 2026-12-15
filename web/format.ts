import type { Parsed, RecurRule } from '../src/shared/types';
import { localParts } from '../src/shared/time';
import { formatClock } from '../src/shared/relative';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const WDS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const WDS_LONG = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

/** "Tue Dec 15, 7 AM" or "Sun Dec 20" for all-day. */
export function formatWhen(iso: string, allDay: boolean, tz: string): string {
  const p = localParts(new Date(iso), tz);
  const date = `${WDS[p.wd]} ${MONTHS[p.mo - 1]} ${p.d}`;
  return allDay ? date : `${date}, ${formatClock(p.h, p.mi)}`;
}

export function describeRecur(r: RecurRule): string {
  if (r.freq === 'day' && r.byWeekday?.length === 5) return 'every weekday';
  if (r.freq === 'day') return r.interval === 1 ? 'daily' : `every ${r.interval} days`;
  if (r.freq === 'week' && r.byWeekday?.length === 1)
    return r.interval === 1 ? `every ${WDS_LONG[r.byWeekday[0]]}` : `every ${r.interval} weeks on ${WDS_LONG[r.byWeekday[0]]}`;
  if (r.freq === 'week') return r.interval === 1 ? 'weekly' : `every ${r.interval} weeks`;
  return r.interval === 1 ? 'monthly' : `every ${r.interval} months`;
}

export function previewParts(p: Parsed, tz: string): string[] {
  const out: string[] = [];
  if (p.recur) out.push(`↻ Repeats ${describeRecur(p.recur)}`);
  if (p.dueAt) out.push(`${p.recur ? 'next ' : '→ '}${formatWhen(p.dueAt, p.allDay, tz)}`);
  if (p.assignee) out.push(`for ${p.assignee}`);
  return out;
}
