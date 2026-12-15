import cron from 'node-cron';
import type { DB } from './db';
import type { Task } from '../shared/types';
import { listView } from './views';
import { listPeople } from './repo';
import { formatDue } from '../shared/relative';

export type Digest = { subject: string; text: string; html: string };

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

export function buildDigest(db: DB, now: Date, tz: string, appUrl?: string): Digest | null {
  const tasks = listView(db, 'now', { now, tz });
  if (!tasks.length) return null;
  const due = (t: Task) => formatDue(t.dueAt, t.allDay, now, tz);
  const late = tasks.filter((t) => due(t).late);
  const today = tasks.filter((t) => !due(t).late);
  const line = (t: Task) => `• ${t.title} (${due(t).text})${t.assignee ? ` for ${t.assignee.name}` : ''}`;
  const parts: string[] = [];
  if (late.length) parts.push('Late', ...late.map(line), '');
  if (today.length) parts.push('Next 24 hours', ...today.map(line), '');
  if (appUrl) parts.push(appUrl);
  const subject = `TodoTwo · ${[late.length ? `${late.length} late` : null, today.length ? `${today.length} today` : null].filter(Boolean).join(', ')}`;

  const rows = (list: Task[], color: string) =>
    list.map((t) => `<tr><td style="padding:8px 0;border-bottom:1px solid #EFEDE7;font-size:15px;color:#1B1B18">${esc(t.title)}${t.assignee ? ` <span style="color:#6B6A63">· ${esc(t.assignee.name)}</span>` : ''}</td>` +
      `<td style="padding:8px 0;border-bottom:1px solid #EFEDE7;font-size:13px;color:${color};text-align:right;white-space:nowrap">${esc(due(t).text)}</td></tr>`).join('');
  const head = (s: string, color: string) => `<tr><td colspan="2" style="padding:16px 0 4px;font-size:12px;font-weight:600;letter-spacing:.06em;text-transform:uppercase;color:${color}">${s}</td></tr>`;
  const html = `<div style="background:#F4F3EF;padding:24px;font-family:Inter,Helvetica,Arial,sans-serif">` +
    `<table cellpadding="0" cellspacing="0" style="max-width:560px;width:100%;margin:0 auto;background:#FFFFFF;border:1px solid #E2E0D8;border-radius:14px;padding:8px 20px 16px">` +
    (late.length ? head(`Late · ${late.length}`, '#B93815') + rows(late, '#B93815') : '') +
    (today.length ? head(`Next 24 hours · ${today.length}`, '#6B6A63') + rows(today, '#6B6A63') : '') +
    (appUrl ? `<tr><td colspan="2" style="padding-top:16px"><a href="${esc(appUrl)}" style="color:#2557D6">Open TodoTwo</a></td></tr>` : '') +
    `</table></div>`;
  return { subject, text: parts.join('\n').trimEnd(), html };
}

export async function sendDigest(cfg: { apiKey: string; from: string; to: string[] }, d: Digest): Promise<void> {
  const r = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { authorization: `Bearer ${cfg.apiKey}`, 'content-type': 'application/json' },
    body: JSON.stringify({ from: cfg.from, to: cfg.to, subject: d.subject, text: d.text, html: d.html }),
  });
  if (!r.ok) throw new Error(`Resend ${r.status}: ${await r.text()}`);
}

export function digestRecipients(db: DB, digestTo?: string): string[] {
  const fromPeople = listPeople(db).map((p) => p.email).filter((e): e is string => !!e);
  if (fromPeople.length) return fromPeople;
  return (digestTo ?? '').split(',').map((s) => s.trim()).filter(Boolean);
}

export type DigestConfig = { tz: string; apiKey?: string; from?: string; digestTo?: string; appUrl?: string };

/** Daily 07:00 household time. Returns the cron task, or null when email isn't configured. */
export function scheduleDigest(db: DB, cfg: DigestConfig) {
  if (!cfg.apiKey || !cfg.from) {
    console.warn('Daily digest disabled: set RESEND_API_KEY and DIGEST_FROM to enable it.');
    return null;
  }
  return cron.schedule('0 7 * * *', async () => {
    try {
      const d = buildDigest(db, new Date(), cfg.tz, cfg.appUrl);
      const to = digestRecipients(db, cfg.digestTo);
      if (d && to.length) await sendDigest({ apiKey: cfg.apiKey!, from: cfg.from!, to }, d);
    } catch (err) {
      console.error('Digest failed', err);
    }
  }, { timezone: cfg.tz });
}
