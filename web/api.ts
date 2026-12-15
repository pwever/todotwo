import type { Person, Task, ViewName } from '../src/shared/types';
import type { PresetId } from '../src/shared/presets';

export class ApiError extends Error {
  constructor(public status: number, public body: { error?: string } | null) {
    super(`api ${status}`);
  }
}

let onUnauthorized: () => void = () => {};
export function setUnauthorizedHandler(fn: () => void) { onUnauthorized = fn; }

async function call<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
  const r = await fetch(path, {
    method,
    credentials: 'same-origin',
    headers: body !== undefined ? { 'content-type': 'application/json' } : undefined,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  if (r.status === 401 && path !== '/api/login') onUnauthorized();
  if (!r.ok) throw new ApiError(r.status, await r.json().catch(() => null));
  return (r.status === 204 ? null : await r.json()) as T;
}

export type Hidden = { upcomingWeek: number; someday: number };
export const login = (passcode: string) => call<null>('/api/login', 'POST', { passcode });
export const getConfig = () => call<{ tz: string; presets: PresetId[] }>('/api/config');
export const getTasks = (view: ViewName, personId?: number | null, tag?: string | null) =>
  call<{ tasks: Task[]; hidden: Hidden }>(
    `/api/tasks?view=${view}${personId ? `&person=${personId}` : ''}${tag ? `&tag=${encodeURIComponent(tag)}` : ''}`,
  );
export const addTask = (input: string) => call<{ task: Task; unknownPerson: string | null }>('/api/tasks', 'POST', { input });
export const patchTask = (id: number, patch: { input?: string; assigneeId?: number | null }) =>
  call<{ task: Task }>(`/api/tasks/${id}`, 'PATCH', patch).then((r) => r.task);
export const postpone = (id: number, to: PresetId | { text: string }) =>
  call<{ task: Task }>(`/api/tasks/${id}/postpone`, 'POST', typeof to === 'string' ? { preset: to } : to).then((r) => r.task);
export const done = (id: number) => call<{ task: Task }>(`/api/tasks/${id}/done`, 'POST').then((r) => r.task);
export const undone = (id: number) => call<{ task: Task }>(`/api/tasks/${id}/undone`, 'POST').then((r) => r.task);
export const remove = (id: number) => call<null>(`/api/tasks/${id}`, 'DELETE');
export const getPeople = () => call<{ people: Person[] }>('/api/people').then((r) => r.people);
export const addPerson = (name: string, color: string, email?: string | null) =>
  call<{ person: Person }>('/api/people', 'POST', { name, color, email: email ?? null }).then((r) => r.person);
export const updatePerson = (id: number, patch: Partial<Omit<Person, 'id'>>) =>
  call<{ person: Person }>(`/api/people/${id}`, 'PATCH', patch).then((r) => r.person);
export const deletePerson = (id: number) => call<null>(`/api/people/${id}`, 'DELETE');
