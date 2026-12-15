import { it, expect } from 'vitest';
import { nextOccurrence, parseRecur } from '../../src/shared/recur';
import { atLocal } from '../../src/shared/time';
const tz = 'America/Los_Angeles';
const L = (y: number, mo: number, d: number, h: number, mi = 0) => atLocal(y, mo, d, h, mi, tz).toISOString();

it('weekly on Tuesday', () => {
  expect(nextOccurrence({ freq: 'week', interval: 1, byWeekday: [2] }, new Date(L(2026, 12, 15, 7)), tz).toISOString()).toBe(L(2026, 12, 22, 7));
});
it('every weekday from Friday is Monday', () => {
  expect(nextOccurrence({ freq: 'day', interval: 1, byWeekday: [1, 2, 3, 4, 5] }, new Date(L(2026, 12, 18, 8)), tz).toISOString()).toBe(L(2026, 12, 21, 8));
});
it('monthly from Jan 31 clamps to Feb 28', () => {
  expect(nextOccurrence({ freq: 'month', interval: 1 }, new Date(L(2027, 1, 31, 9)), tz).toISOString()).toBe(L(2027, 2, 28, 9));
});
it('daily across DST keeps 07:00 local', () => {
  const r = nextOccurrence({ freq: 'day', interval: 1 }, new Date(L(2027, 3, 13, 7)), tz);
  expect(r.toISOString()).toBe('2027-03-14T14:00:00.000Z');
});
it('recognises phrases', () => {
  expect(parseRecur('water plants daily')?.rule).toEqual({ freq: 'day', interval: 1 });
  expect(parseRecur('standup every weekday 9am')?.rule).toEqual({ freq: 'day', interval: 1, byWeekday: [1, 2, 3, 4, 5] });
  expect(parseRecur('payroll every 2 weeks')?.rule).toEqual({ freq: 'week', interval: 2 });
  expect(parseRecur('rent monthly')?.rule).toEqual({ freq: 'month', interval: 1 });
  expect(parseRecur('piano every Mondays')?.rule).toEqual({ freq: 'week', interval: 1, byWeekday: [1] });
  expect(parseRecur('call grandma sunday')).toBeNull();
});
