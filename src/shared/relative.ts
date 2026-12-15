import { localParts } from './time';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const WDS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function formatClock(h: number, m: number): string {
  const ap = h < 12 ? 'AM' : 'PM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return m === 0 ? `${h12} ${ap}` : `${h12}:${String(m).padStart(2, '0')} ${ap}`;
}

/** Calendar-day difference between two instants in tz (b - a). */
export function dayDiff(a: Date, b: Date, tz: string): number {
  const pa = localParts(a, tz);
  const pb = localParts(b, tz);
  return Math.round((Date.UTC(pb.y, pb.mo - 1, pb.d) - Date.UTC(pa.y, pa.mo - 1, pa.d)) / 86400000);
}

/** Quiet relative due text: "in 4h", "tomorrow 4 PM", "2 days late". */
export function formatDue(dueAt: string | null, allDay: boolean, now: Date, tz: string): { text: string; late: boolean } {
  if (!dueAt) return { text: '', late: false };
  const due = new Date(dueAt);
  const days = dayDiff(now, due, tz);
  const p = localParts(due, tz);
  const dateText = `${MONTHS[p.mo - 1]} ${p.d}`;
  if (allDay) {
    if (days === 0) return { text: 'today', late: false };
    if (days === 1) return { text: 'tomorrow', late: false };
    if (days === -1) return { text: 'yesterday', late: true };
    if (days < -1) return { text: `${-days} days late`, late: true };
    if (days <= 6) return { text: WDS[p.wd], late: false };
    return { text: dateText, late: false };
  }
  const mins = Math.round((due.getTime() - now.getTime()) / 60000);
  if (mins < 0) {
    if (days === 0) return { text: -mins < 60 ? `${-mins} min late` : `${Math.round(-mins / 60)}h late`, late: true };
    if (days === -1) return { text: 'yesterday', late: true };
    return { text: `${-days} days late`, late: true };
  }
  if (days === 0) return { text: mins < 60 ? `in ${mins} min` : `in ${Math.round(mins / 60)}h`, late: false };
  const clock = formatClock(p.h, p.mi);
  if (days === 1) return { text: `tomorrow ${clock}`, late: false };
  if (days <= 6) return { text: `${WDS[p.wd]} ${clock}`, late: false };
  return { text: dateText, late: false };
}
