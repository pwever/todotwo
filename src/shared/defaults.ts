/** Household time defaults (spec: Entry and parsing). Hours are local, 24h. */
export const DEFAULTS = {
  tonight: { h: 20, m: 0 },
  tomorrow: { h: 9, m: 0 },
  morning: { h: 9, m: 0 },
  afternoon: { h: 14, m: 0 },
  evening: { h: 19, m: 0 },
  weekend: { weekday: 6, h: 10, m: 0 },
  nextWeek: { weekday: 1, h: 9, m: 0 },
  month: { h: 9, m: 0 },
  recurDefault: { h: 9, m: 0 },
  tonightCutoffHour: 19,
} as const;
export const DEFAULT_TZ = 'America/Los_Angeles';
