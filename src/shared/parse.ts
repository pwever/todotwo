import * as chrono from 'chrono-node';
import type { Parsed, Token } from './types';
import { DEFAULTS } from './defaults';
import { atLocal, tzOffsetMinutes } from './time';
import { parseRecur, firstOccurrence } from './recur';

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

function parseTimeText(timeText: string, now: Date, offset: number): { h: number; m: number } | null {
  const implied = impliedTime(timeText);
  if (implied) return implied;
  const r = chrono.parse(timeText, { instant: now, timezone: offset })[0];
  if (r && r.start.isCertain('hour')) return { h: r.start.get('hour') ?? 0, m: r.start.get('minute') ?? 0 };
  return null;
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

  const offset = tzOffsetMinutes(now, tz);
  let dueAt: Date | null = null;
  let allDay = false;
  let recur: Parsed['recur'] = null;

  const rm = parseRecur(work);
  if (rm) {
    recur = rm.rule;
    add('recur', rm.start, rm.end);
    const t = (rm.timeText && parseTimeText(rm.timeText, now, offset)) || DEFAULTS.recurDefault;
    dueAt = firstOccurrence(rm.rule, now, t.h, t.m, tz);
  } else {
    const results = chrono.parse(work, { instant: now, timezone: offset }, { forwardDate: true });
    const r = results[results.length - 1];
    if (r) {
      let start = r.index;
      const lead = LEAD_RE.exec(work.slice(0, start));
      if (lead) start = lead.index + (lead[0].startsWith(' ') ? 1 : 0);
      const end = r.index + r.text.length;
      const g = (k: Parameters<typeof r.start.get>[0]) => r.start.get(k) ?? 0;
      const [y, mo, d] = [g('year'), g('month'), g('day')];
      const implied = impliedTime(r.text);
      if (r.start.isCertain('hour')) dueAt = atLocal(y, mo, d, g('hour'), g('minute'), tz);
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
