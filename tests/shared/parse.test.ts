import { describe, it, expect } from 'vitest';
import { parseEntry } from '../../src/shared/parse';

const now = new Date('2026-12-14T23:00:00Z'); // Mon 3 PM PST
const tz = 'America/Los_Angeles';

const cases: [string, Record<string, unknown>][] = [
  ['Drag out trash on Tuesday morning #home', { title: 'Drag out trash', tags: ['home'], dueAt: '2026-12-15T17:00:00.000Z', allDay: false }],
  ['Call Jason in 3 weeks #call', { title: 'Call Jason', tags: ['call'], dueAt: '2027-01-04T23:00:00.000Z' }],
  ['Turn the compost next February #garden #home', { title: 'Turn the compost', tags: ['garden', 'home'], allDay: true, dueAt: '2027-02-01T08:00:00.000Z' }],
  ['Pay electricity bill tonight #finance', { title: 'Pay electricity bill', dueAt: '2026-12-15T04:00:00.000Z', allDay: false }],
  ['Pick up dry cleaning tomorrow', { title: 'Pick up dry cleaning', dueAt: '2026-12-15T17:00:00.000Z' }],
  ['Book flights Dec 20', { title: 'Book flights', allDay: true, dueAt: '2026-12-20T08:00:00.000Z' }],
  ['Clean garage', { title: 'Clean garage', dueAt: null, allDay: false, recur: null, tags: [], assignee: null }],
  ['Watch "Tuesday" #film', { title: 'Watch "Tuesday"', dueAt: null, tags: ['film'] }],
];

describe('parseEntry', () => {
  it.each(cases)('%s', (input, expected) => {
    expect(parseEntry(input, now, tz)).toMatchObject(expected);
  });

  it('parses recurrence with @person', () => {
    expect(parseEntry('Take out the trash every Tue 7am #home @Jo', now, tz)).toMatchObject({
      title: 'Take out the trash', assignee: 'Jo', tags: ['home'],
      dueAt: '2026-12-15T15:00:00.000Z', recur: { freq: 'week', interval: 1, byWeekday: [2] },
    });
  });

  it('tokens cover the source text', () => {
    const input = 'Take out the trash every Tue 7am #home @Jo';
    const p = parseEntry(input, now, tz);
    expect(p.tokens.map((t) => [t.kind, t.text])).toEqual([
      ['recur', 'every Tue 7am'], ['tag', '#home'], ['person', '@Jo'],
    ]);
    for (const t of p.tokens) expect(input.slice(t.start, t.end)).toBe(t.text);
  });

  it('DST', () => {
    expect(parseEntry('x tomorrow 9am', new Date('2027-03-13T20:00:00Z'), tz).dueAt).toBe('2027-03-14T16:00:00.000Z');
  });

  it('only tokens gives empty title', () => {
    expect(parseEntry('#home tomorrow', now, tz).title).toBe('');
  });

  it('lower-cases and de-dupes tags, tidies whitespace', () => {
    const p = parseEntry('  Buy   milk #Home #home  ', now, tz);
    expect(p.tags).toEqual(['home']);
    expect(p.title).toBe('Buy milk');
  });
});
