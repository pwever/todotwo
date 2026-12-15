import type { RecurRule } from './types';
import { atLocal, localParts, addLocalDays } from './time';

const WEEKDAYS: Record<string, number> = { sun: 0, mon: 1, tue: 2, wed: 3, thu: 4, fri: 5, sat: 6 };

const RECUR_RE = new RegExp(
  String.raw`\b(?:every\s+(?:(other)\s+)?(?:(\d+)\s+)?(weekdays?|days?|weeks?|months?|(?:sun|mon|tue|wed|thu|fri|sat)[a-z]*)|(daily|weekly|monthly))\b` +
    String.raw`(?:\s+(?:at\s+)?(\d{1,2}(?::\d{2})?\s*(?:am|pm)|\d{1,2}:\d{2}|noon|morning|afternoon|evening|tonight))?`,
  'i',
);

export type RecurMatch = { rule: RecurRule; start: number; end: number; timeText: string | null };

/** Finds a recurrence phrase ("every Tue 7am", "daily", "every 2 weeks") in text. */
export function parseRecur(text: string): RecurMatch | null {
  const m = RECUR_RE.exec(text);
  if (!m) return null;
  const interval = m[1] ? 2 : m[2] ? Math.max(1, parseInt(m[2], 10)) : 1;
  const unit = (m[3] ?? m[4]).toLowerCase();
  let rule: RecurRule;
  if (unit === 'daily' || unit.startsWith('day')) rule = { freq: 'day', interval };
  else if (unit.startsWith('weekday')) rule = { freq: 'day', interval: 1, byWeekday: [1, 2, 3, 4, 5] };
  else if (unit === 'weekly' || unit.startsWith('week')) rule = { freq: 'week', interval };
  else if (unit === 'monthly' || unit.startsWith('month')) rule = { freq: 'month', interval };
  else rule = { freq: 'week', interval, byWeekday: [WEEKDAYS[unit.slice(0, 3)]] };
  return { rule, start: m.index, end: m.index + m[0].length, timeText: m[5] ?? null };
}

function daysInMonth(y: number, mo: number) {
  return new Date(Date.UTC(y, mo, 0)).getUTCDate();
}

/** Next occurrence strictly after `from`, keeping from's local time of day. */
export function nextOccurrence(rule: RecurRule, from: Date, tz: string): Date {
  const p = localParts(from, tz);
  if (rule.freq === 'month') {
    let mo = p.mo + rule.interval;
    const y = p.y + Math.floor((mo - 1) / 12);
    mo = ((mo - 1) % 12) + 1;
    return atLocal(y, mo, Math.min(p.d, daysInMonth(y, mo)), p.h, p.mi, tz);
  }
  const wds = rule.byWeekday;
  if (rule.freq === 'week' && wds && wds.length === 1 && wds[0] !== p.wd) {
    // from is not on the rule's weekday: walk forward to it.
    let d = addLocalDays(from, 1, tz);
    while (localParts(d, tz).wd !== wds[0]) d = addLocalDays(d, 1, tz);
    return d;
  }
  if (rule.freq === 'week' && (!wds || wds.length === 1)) return addLocalDays(from, 7 * rule.interval, tz);
  let d = addLocalDays(from, rule.freq === 'day' && !wds ? rule.interval : 1, tz);
  if (wds) while (!wds.includes(localParts(d, tz).wd)) d = addLocalDays(d, 1, tz);
  return d;
}

/** First occurrence at or after `now` at local h:mi. */
export function firstOccurrence(rule: RecurRule, now: Date, h: number, mi: number, tz: string): Date {
  const p = localParts(now, tz);
  let d = atLocal(p.y, p.mo, p.d, h, mi, tz);
  const ok = (x: Date) => !rule.byWeekday || rule.byWeekday.includes(localParts(x, tz).wd);
  for (let i = 0; i < 8; i++) {
    if (d.getTime() >= now.getTime() && ok(d)) return d;
    d = addLocalDays(d, 1, tz);
  }
  return d;
}

/** Adds the series anchors (time of day, weekday, day of month) taken from its first occurrence. */
export function anchorRule(rule: RecurRule, first: Date, tz: string): RecurRule {
  const p = localParts(first, tz);
  const out: RecurRule = { ...rule, at: [p.h, p.mi] };
  if (rule.freq === 'week' && !rule.byWeekday) out.byWeekday = [p.wd];
  if (rule.freq === 'month') out.monthDay = p.d;
  return out;
}

/**
 * The next slot of the series strictly after `after`, using the rule's anchors rather
 * than the (possibly postponed) due time. `due` is the occurrence being completed.
 */
export function nextSlotAfter(rule: RecurRule, due: Date, after: Date, tz: string): Date {
  const dp = localParts(due, tz);
  const [h, m] = rule.at ?? [dp.h, dp.mi];
  if (rule.interval > 1) {
    let d = atLocal(dp.y, dp.mo, dp.d, h, m, tz);
    for (let i = 0; i < 2000 && d.getTime() <= after.getTime(); i++) d = nextOccurrence(rule, d, tz);
    return d;
  }
  const ap = localParts(after, tz);
  if (rule.freq === 'month') {
    const md = rule.monthDay ?? dp.d;
    for (let i = 0; i < 24; i++) {
      const mo0 = ap.mo - 1 + i;
      const y = ap.y + Math.floor(mo0 / 12);
      const mo = (mo0 % 12) + 1;
      const t = atLocal(y, mo, Math.min(md, daysInMonth(y, mo)), h, m, tz);
      if (t.getTime() > after.getTime()) return t;
    }
  }
  const wds = rule.byWeekday ?? (rule.freq === 'week' ? [dp.wd] : null);
  for (let i = 0; i < 400; i++) {
    const t = atLocal(ap.y, ap.mo, ap.d + i, h, m, tz);
    if (t.getTime() > after.getTime() && (!wds || wds.includes(localParts(t, tz).wd))) return t;
  }
  return nextOccurrence(rule, after, tz);
}
