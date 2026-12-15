export type TokenKind = 'date' | 'recur' | 'tag' | 'person';
export type Token = { kind: TokenKind; start: number; end: number; text: string };
/** `at` is the series' local time of day and `monthDay` its day of month, so a postpone moves only one occurrence. */
export type RecurRule = { freq: 'day' | 'week' | 'month'; interval: number; byWeekday?: number[]; at?: [number, number]; monthDay?: number };
export type Parsed = {
  title: string;
  dueAt: string | null;
  allDay: boolean;
  recur: RecurRule | null;
  tags: string[];
  assignee: string | null;
  tokens: Token[];
};
export type Person = { id: number; name: string; color: string; email: string | null };
export type Tag = { id: number; name: string; bg: string; fg: string };
export type Task = {
  id: number;
  title: string;
  rawInput: string;
  dueAt: string | null;
  allDay: boolean;
  recur: RecurRule | null;
  assignee: Person | null;
  tags: Tag[];
  postponeCount: number;
  doneAt: string | null;
};
export type ViewName = 'now' | 'upcoming' | 'someday' | 'done';
