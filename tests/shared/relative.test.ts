import { it, expect } from 'vitest';
import { formatDue } from '../../src/shared/relative';
import { atLocal } from '../../src/shared/time';
const tz = 'America/Los_Angeles';
const now = new Date('2026-12-14T23:00:00Z'); // Mon Dec 14, 3 PM
const L = (y: number, mo: number, d: number, h: number, mi = 0) => atLocal(y, mo, d, h, mi, tz).toISOString();

it('formats due text', () => {
  expect(formatDue(L(2026, 12, 14, 19), false, now, tz)).toEqual({ text: 'in 4h', late: false });
  expect(formatDue(L(2026, 12, 15, 16), false, now, tz)).toEqual({ text: 'tomorrow 4 PM', late: false });
  expect(formatDue(L(2026, 12, 12, 10), false, now, tz)).toEqual({ text: '2 days late', late: true });
  expect(formatDue(L(2026, 12, 13, 10), false, now, tz)).toEqual({ text: 'yesterday', late: true });
  expect(formatDue(L(2026, 12, 14, 0), true, now, tz)).toEqual({ text: 'today', late: false });
  expect(formatDue(L(2026, 12, 28, 0), true, now, tz)).toEqual({ text: 'Dec 28', late: false });
  expect(formatDue(null, false, now, tz)).toEqual({ text: '', late: false });
});
it('minutes and later this week', () => {
  expect(formatDue(L(2026, 12, 14, 15, 20), false, now, tz)).toEqual({ text: 'in 20 min', late: false });
  expect(formatDue(L(2026, 12, 14, 14, 30), false, now, tz)).toEqual({ text: '30 min late', late: true });
  expect(formatDue(L(2026, 12, 17, 17, 30), false, now, tz)).toEqual({ text: 'Thu 5:30 PM', late: false });
});
