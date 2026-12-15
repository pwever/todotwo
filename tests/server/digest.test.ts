import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { openDb } from '../../src/server/db';
import * as repo from '../../src/server/repo';
import { buildDigest, sendDigest, scheduleDigest, digestRecipients } from '../../src/server/digest';

const tz = 'America/Los_Angeles';
const now = new Date('2026-12-14T23:00:00Z');
let db: ReturnType<typeof openDb>;
beforeEach(() => { db = openDb(':memory:'); });
afterEach(() => vi.restoreAllMocks());

function seed() {
  const jo = repo.createPerson(db, 'Jo', '#8A4B12', 'jo@example.com');
  const a = repo.createTask(db, 'Renew registration', now, tz).task;
  repo.postponeTask(db, a.id, new Date('2026-12-13T18:00:00Z'));
  const b = repo.createTask(db, 'Call dentist', now, tz).task;
  repo.postponeTask(db, b.id, new Date('2026-12-12T18:00:00Z'));
  for (const s of ['Book flights in 4 hours', 'Dry cleaning tonight @Jo', 'Plants tonight', 'Piano tomorrow 1pm', 'Bill tonight'])
    repo.createTask(db, s, now, tz);
  return jo;
}

describe('digest', () => {
  it('summarises late first', () => {
    seed();
    const d = buildDigest(db, now, tz)!;
    expect(d.subject).toBe('TodoTwo · 2 late, 5 today');
    const lines = d.text.split('\n');
    expect(lines[0]).toBe('Late');
    expect(lines[1]).toBe('• Call dentist (2 days late)');
    expect(lines[2]).toBe('• Renew registration (yesterday)');
    expect(d.text).toContain('• Dry cleaning (in 5h) for Jo');
    expect(d.html).toContain('<table');
  });

  it('is null when nothing is due', () => {
    expect(buildDigest(db, now, tz)).toBeNull();
  });

  it('sends via Resend', async () => {
    const f = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('{}', { status: 200 }));
    await sendDigest({ apiKey: 'k', from: 'TodoTwo <t@example.com>', to: ['a@example.com'] }, { subject: 's', text: 't', html: 'h' });
    expect(f).toHaveBeenCalledTimes(1);
    const [url, init] = f.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('https://api.resend.com/emails');
    expect((init.headers as Record<string, string>).authorization).toBe('Bearer k');
    expect(JSON.parse(init.body as string).to).toEqual(['a@example.com']);
  });

  it('recipients are people with email, else DIGEST_TO', () => {
    expect(digestRecipients(db, 'x@example.com, y@example.com')).toEqual(['x@example.com', 'y@example.com']);
    seed();
    expect(digestRecipients(db, 'x@example.com')).toEqual(['jo@example.com']);
  });

  it('does nothing without an API key', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(scheduleDigest(db, { tz, apiKey: undefined, from: undefined, digestTo: undefined })).toBeNull();
    expect(warn).toHaveBeenCalled();
  });
});
