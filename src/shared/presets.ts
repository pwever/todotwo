import { DEFAULTS } from './defaults';
import { atLocal, localParts } from './time';

export type PresetId = 'tonight' | 'tomorrow' | 'weekend' | 'nextWeek' | 'month' | 'someday';
export const PRESETS: PresetId[] = ['tonight', 'tomorrow', 'weekend', 'nextWeek', 'month', 'someday'];
export const PRESET_LABELS: Record<PresetId, string> = {
  tonight: 'Tonight', tomorrow: 'Tomorrow', weekend: 'This weekend', nextWeek: 'Next week', month: 'In a month', someday: 'Someday',
};

function nextWeekday(now: Date, wd: number, h: number, m: number, tz: string): Date {
  const p = localParts(now, tz);
  let add = (wd - p.wd + 7) % 7;
  if (add === 0) add = 7;
  return atLocal(p.y, p.mo, p.d + add, h, m, tz);
}

/** When a postpone preset lands. null means Someday (no date). */
export function presetTime(id: PresetId, now: Date, tz: string): Date | null {
  const p = localParts(now, tz);
  switch (id) {
    case 'tonight': return atLocal(p.y, p.mo, p.d, DEFAULTS.tonight.h, DEFAULTS.tonight.m, tz);
    case 'tomorrow': return atLocal(p.y, p.mo, p.d + 1, DEFAULTS.tomorrow.h, DEFAULTS.tomorrow.m, tz);
    case 'weekend': return nextWeekday(now, DEFAULTS.weekend.weekday, DEFAULTS.weekend.h, DEFAULTS.weekend.m, tz);
    case 'nextWeek': return nextWeekday(now, DEFAULTS.nextWeek.weekday, DEFAULTS.nextWeek.h, DEFAULTS.nextWeek.m, tz);
    case 'month': {
      const mo = p.mo === 12 ? 1 : p.mo + 1;
      const y = p.mo === 12 ? p.y + 1 : p.y;
      const dim = new Date(Date.UTC(y, mo, 0)).getUTCDate();
      return atLocal(y, mo, Math.min(p.d, dim), DEFAULTS.month.h, DEFAULTS.month.m, tz);
    }
    case 'someday': return null;
  }
}

export function availablePresets(now: Date, tz: string): PresetId[] {
  const late = localParts(now, tz).h >= DEFAULTS.tonightCutoffHour;
  return PRESETS.filter((id) => !(late && id === 'tonight'));
}

export function isPresetId(x: unknown): x is PresetId {
  return typeof x === 'string' && (PRESETS as string[]).includes(x);
}
