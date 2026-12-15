import { describe, it, expect, afterEach } from 'vitest';
import { parseEntry } from '../../src/shared/parse';
import { atLocal } from '../../src/shared/time';

const tz = 'America/Los_Angeles';
const L = (y: number, mo: number, d: number, h: number, mi = 0) => atLocal(y, mo, d, h, mi, tz).toISOString();
const ORIGINAL_TZ = process.env.TZ;
afterEach(() => { process.env.TZ = ORIGINAL_TZ; });

describe('runtime time zone does not change results', () => {
  const cases: [string, Date][] = [
    ['Mow lawn this weekend', new Date(L(2027, 11, 6, 16))],
    ['Standup monday morning', new Date(L(2026, 12, 14, 15))],
    ['Call friday 3pm', new Date(L(2026, 12, 14, 15))],
    ['x tomorrow 9am', new Date('2027-03-13T20:00:00Z')],
    ['Call Jason in 3 weeks', new Date(L(2026, 12, 14, 15))],
    ['Book flights Dec 20', new Date(L(2026, 12, 14, 15))],
  ];
  for (const zone of ['Asia/Tokyo', 'Europe/London', 'UTC', 'Australia/Sydney', 'Pacific/Kiritimati']) {
    it(`TZ=${zone}`, () => {
      process.env.TZ = 'America/Los_Angeles';
      const expected = cases.map(([s, n]) => parseEntry(s, n, tz).dueAt);
      process.env.TZ = zone;
      expect(cases.map(([s, n]) => parseEntry(s, n, tz).dueAt)).toEqual(expected);
    });
  }
});

describe('hours without am/pm', () => {
  const tenAm = new Date(L(2026, 12, 15, 10));
  it('"at 5" during the day is 5 PM today', () => {
    expect(parseEntry('Pick up the kids at 5', tenAm, tz).dueAt).toBe(L(2026, 12, 15, 17));
  });
  it('"at 11" before 11 AM is 11 AM today', () => {
    expect(parseEntry('Call at 11', tenAm, tz).dueAt).toBe(L(2026, 12, 15, 11));
  });
  it('"at 9" after 9 AM is 9 PM today', () => {
    expect(parseEntry('Call at 9', tenAm, tz).dueAt).toBe(L(2026, 12, 15, 21));
  });
  it('"tomorrow at 5" is 5 PM tomorrow', () => {
    expect(parseEntry('Pick up tomorrow at 5', tenAm, tz).dueAt).toBe(L(2026, 12, 16, 17));
  });
});

describe('weekend', () => {
  it('typed weekend is Saturday 10 AM, timed', () => {
    const p = parseEntry('Mow lawn this weekend', new Date(L(2026, 12, 14, 15)), tz);
    expect(p).toMatchObject({ title: 'Mow lawn', dueAt: L(2026, 12, 19, 10), allDay: false });
  });
});
