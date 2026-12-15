const fmtCache = new Map<string, Intl.DateTimeFormat>();
function fmt(tz: string) {
  let f = fmtCache.get(tz);
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', {
      timeZone: tz, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric',
      hour: 'numeric', minute: 'numeric', second: 'numeric', weekday: 'short',
    });
    fmtCache.set(tz, f);
  }
  return f;
}
const WD: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };

export type LocalParts = { y: number; mo: number; d: number; h: number; mi: number; s: number; wd: number };

/** Wall-clock parts of `date` in `tz`. mo is 1-12, wd 0=Sunday. */
export function localParts(date: Date, tz: string): LocalParts {
  const p: Record<string, string> = {};
  for (const x of fmt(tz).formatToParts(date)) p[x.type] = x.value;
  return { y: +p.year, mo: +p.month, d: +p.day, h: +p.hour, mi: +p.minute, s: +p.second, wd: WD[p.weekday] };
}

/** Offset of tz from UTC at `date`, in minutes (PST = -480). */
export function tzOffsetMinutes(date: Date, tz: string): number {
  const p = localParts(date, tz);
  const asUtc = Date.UTC(p.y, p.mo - 1, p.d, p.h, p.mi, p.s);
  return Math.round((asUtc - Math.floor(date.getTime() / 1000) * 1000) / 60000);
}

/** The instant whose wall-clock time in tz is y-mo-d h:mi. Day/month overflow is normalised. */
export function atLocal(y: number, mo: number, d: number, h: number, mi: number, tz: string): Date {
  const guess = Date.UTC(y, mo - 1, d, h, mi);
  let t = guess - tzOffsetMinutes(new Date(guess), tz) * 60000;
  const off2 = tzOffsetMinutes(new Date(t), tz);
  t = guess - off2 * 60000;
  return new Date(t);
}

export function startOfLocalDay(date: Date, tz: string): Date {
  const p = localParts(date, tz);
  return atLocal(p.y, p.mo, p.d, 0, 0, tz);
}

/** Add whole local days, keeping wall-clock time. */
export function addLocalDays(date: Date, days: number, tz: string): Date {
  const p = localParts(date, tz);
  return atLocal(p.y, p.mo, p.d + days, p.h, p.mi, tz);
}
