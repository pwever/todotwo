import * as chrono from 'chrono-node';
import type { Parsed, Token } from './types';
import { DEFAULTS } from './defaults';
import { atLocal, localParts } from './time';
import { presetTime } from './presets';
import { parseRecur, firstOccurrence, anchorRule } from './recur';

const TAG_RE = /(^|\s)#([\p{L}\p{N}_-]+)/gu;
const PERSON_RE = /(^|\s)@(\p{L}[\p{L}\p{N}_-]*)/u;
const LEAD_RE = /(?:^|\s)(on|at|by|due|next|this)\s+$/i;

function blank(s: string, start: number, end: number) {
  return s.slice(0, start) + ' '.repeat(end - start) + s.slice(end);
}

/** Local h:mi implied by words in a date phrase, or null for all-day. */
function impliedTime(text: string): { h: number; m: number } | null {
  const t = text.toLowerCase();
  if (/morning/.test(t)) return DEFAULTS.morning;
  if (/afternoon/.test(t)) return DEFAULTS.afternoon;
  if (/evening/.test(t)) return DEFAULTS.evening;
  if (/tonight|\bnight\b/.test(t)) return DEFAULTS.tonight;
  if (/noon/.test(t)) return { h: 12, m: 0 };
  if (/tomorrow/.test(t)) return DEFAULTS.tomorrow;
  return null;
}

/**
 * A Date whose *runtime-local* fields equal the household's wall clock at `now`.
 * chrono reasons in runtime-local time, so this makes the browser (any time zone)
 * and the server agree. Components read back from chrono are household wall-clock.
 */
function wallClockRef(now: Date, tz: string): Date {
  const p = localParts(now, tz);
  return new Date(p.y, p.mo - 1, p.d, p.h, p.mi, p.s);
}

function parseTimeText(timeText: string, ref: Date): { h: number; m: number } | null {
  const implied = impliedTime(timeText);
  if (implied) return implied;
  const r = chrono.parse(timeText, ref)[0];
  if (r && r.start.isCertain('hour')) return { h: r.start.get('hour') ?? 0, m: r.start.get('minute') ?? 0 };
  return null;
}

/**
 * "at 5" has no am/pm. 1–6 means afternoon/evening. 7–11 means the next time that
 * hour comes round (morning if still ahead today, else tonight). With an explicit day,
 * 7–11 stays morning.
 */
function guessMeridiem(h: number, mi: number, day: [number, number, number] | null, now: Date, tz: string): Date {
  if (day) return atLocal(day[0], day[1], day[2], h <= 6 ? h + 12 : h, mi, tz);
  const p = localParts(now, tz);
  const candidates = h <= 6 ? [[0, h + 12], [1, h + 12]] : [[0, h], [0, h + 12], [1, h]];
  for (const [add, hh] of candidates) {
    const t = atLocal(p.y, p.mo, p.d + add, hh, mi, tz);
    if (t.getTime() > now.getTime()) return t;
  }
  return atLocal(p.y, p.mo, p.d + 1, h, mi, tz);
}

/** Parse one line of task entry. Text inside double quotes is never parsed. */
export function parseEntry(input: string, now: Date, tz: string): Parsed {
  const tokens: Token[] = [];
  // Mask quoted spans so no rule matches inside them.
  let work = input.replace(/"[^"]*"/g, (q) => '\u0001'.repeat(q.length));
  const add = (kind: Token['kind'], start: number, end: number) => {
    tokens.push({ kind, start, end, text: input.slice(start, end) });
    work = blank(work, start, end);
  };

  const tags: string[] = [];
  for (const m of [...work.matchAll(TAG_RE)]) {
    const start = m.index! + m[1].length;
    add('tag', start, start + 1 + m[2].length);
    const name = m[2].toLowerCase();
    if (!tags.includes(name)) tags.push(name);
  }

  let assignee: string | null = null;
  const pm = PERSON_RE.exec(work);
  if (pm) {
    const start = pm.index + pm[1].length;
    add('person', start, start + 1 + pm[2].length);
    assignee = pm[2];
  }

  const ref = wallClockRef(now, tz);
  let dueAt: Date | null = null;
  let allDay = false;
  let recur: Parsed['recur'] = null;

  const rm = parseRecur(work);
  if (rm) {
    recur = rm.rule;
    add('recur', rm.start, rm.end);
    const t = (rm.timeText && parseTimeText(rm.timeText, ref)) || DEFAULTS.recurDefault;
    dueAt = firstOccurrence(rm.rule, now, t.h, t.m, tz);
    recur = anchorRule(rm.rule, dueAt, tz);
  } else {
    const results = chrono.parse(work, ref, { forwardDate: true });
    const r = results[results.length - 1];
    if (r) {
      let start = r.index;
      const lead = LEAD_RE.exec(work.slice(0, start));
      if (lead) start = lead.index + (lead[0].startsWith(' ') ? 1 : 0);
      const end = r.index + r.text.length;
      const g = (k: Parameters<typeof r.start.get>[0]) => r.start.get(k) ?? 0;
      const [y, mo, d] = [g('year'), g('month'), g('day')];
      const implied = impliedTime(r.text);
      if (/weekend/i.test(r.text)) dueAt = presetTime('weekend', now, tz);
      else if (r.start.isCertain('hour') && !r.start.isCertain('meridiem') && g('hour') >= 1 && g('hour') <= 11)
        dueAt = guessMeridiem(g('hour'), g('minute'), r.start.isCertain('day') ? [y, mo, d] : null, now, tz);
      else if (r.start.isCertain('hour')) dueAt = atLocal(y, mo, d, g('hour'), g('minute'), tz);
      else if (implied) dueAt = atLocal(y, mo, d, implied.h, implied.m, tz);
      else if (/^in\s|from now/i.test(r.text)) dueAt = atLocal(y, mo, d, g('hour'), g('minute'), tz);
      else {
        dueAt = atLocal(y, mo, d, 0, 0, tz);
        allDay = true;
      }
      add('date', start, end);
    }
  }

  tokens.sort((a, b) => a.start - b.start);
  let title = '';
  let pos = 0;
  for (const t of tokens) {
    title += input.slice(pos, t.start) + ' ';
    pos = t.end;
  }
  title = (title + input.slice(pos)).replace(/\s+/g, ' ').trim();

  return { title, dueAt: dueAt ? dueAt.toISOString() : null, allDay, recur, tags, assignee, tokens };
}
