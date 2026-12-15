import { it, expect } from 'vitest';
import { presetTime, availablePresets } from '../../src/shared/presets';
import { atLocal } from '../../src/shared/time';
const tz = 'America/Los_Angeles';
const now = new Date('2026-12-14T23:00:00Z');
const L = (y: number, mo: number, d: number, h: number) => atLocal(y, mo, d, h, 0, tz).toISOString();

it('presets from Monday 3 PM', () => {
  expect(presetTime('tonight', now, tz)?.toISOString()).toBe('2026-12-15T04:00:00.000Z');
  expect(presetTime('tomorrow', now, tz)?.toISOString()).toBe('2026-12-15T17:00:00.000Z');
  expect(presetTime('weekend', now, tz)?.toISOString()).toBe(L(2026, 12, 19, 10));
  expect(presetTime('nextWeek', now, tz)?.toISOString()).toBe(L(2026, 12, 21, 9));
  expect(presetTime('month', now, tz)?.toISOString()).toBe(L(2027, 1, 14, 9));
  expect(presetTime('someday', now, tz)).toBeNull();
});
it('weekend from Saturday 11 AM is next Saturday', () => {
  expect(presetTime('weekend', new Date(L(2026, 12, 19, 11)), tz)?.toISOString()).toBe(L(2026, 12, 26, 10));
});
it('tonight is hidden after 19:00', () => {
  expect(availablePresets(new Date(atLocal(2026, 12, 14, 19, 30, tz)), tz)).not.toContain('tonight');
  expect(availablePresets(now, tz)).toEqual(['tonight', 'tomorrow', 'weekend', 'nextWeek', 'month', 'someday']);
});
it('tomorrow across DST', () => {
  expect(presetTime('tomorrow', new Date('2027-03-13T20:00:00Z'), tz)?.toISOString()).toBe('2027-03-14T16:00:00.000Z');
});
