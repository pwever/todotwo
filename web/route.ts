import type { ViewName } from '../src/shared/types';

export type RouteName = ViewName | 'settings';
export type Route = { view: RouteName; tag: string | null; personId: number | null };
const NAMES: RouteName[] = ['now', 'upcoming', 'someday', 'done', 'settings'];

/** `#/upcoming?tag=travel&person=3` → { view, tag, personId }. Unknown parts fall back to defaults. */
export function parseHash(hash: string): Route {
  const [path, query = ''] = hash.replace(/^#\/?/, '').split('?');
  const q = new URLSearchParams(query);
  const view = NAMES.includes(path as RouteName) ? (path as RouteName) : 'now';
  const person = Number(q.get('person'));
  return { view, tag: q.get('tag') || null, personId: Number.isInteger(person) && person > 0 ? person : null };
}

export function buildHash(r: Route): string {
  const q = new URLSearchParams();
  if (r.tag) q.set('tag', r.tag);
  if (r.personId) q.set('person', String(r.personId));
  const s = q.toString();
  return `#/${r.view}${s ? `?${s}` : ''}`;
}
