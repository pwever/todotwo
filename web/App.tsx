import { useCallback, useEffect, useRef, useState } from 'preact/hooks';
import type { Person, Task, ViewName } from '../src/shared/types';
import { DEFAULT_TZ } from '../src/shared/defaults';
import * as api from './api';
import { EntryField } from './components/EntryField';
import { PeopleFilter } from './components/PeopleFilter';
import { NowView } from './views/Now';
import { UpcomingView } from './views/Upcoming';
import { SomedayView } from './views/Someday';
import { DoneView } from './views/Done';
import { SettingsView } from './views/Settings';
import { Login } from './views/Login';
import { KeyboardNav } from './components/KeyboardNav';
import { ToastHost } from './components/Toast';
import { AppContext } from './context';
import type { PresetId } from '../src/shared/presets';
import { buildHash, parseHash, type Route } from './route';

const VIEWS: { id: ViewName; label: string }[] = [
  { id: 'now', label: 'Now' }, { id: 'upcoming', label: 'Upcoming' }, { id: 'someday', label: 'Someday' }, { id: 'done', label: 'Done' },
];


export function App() {
  const [authed, setAuthed] = useState(true);
  const [loc, setLoc] = useState<Route>(parseHash(location.hash));
  const route = loc.view;
  const personId = loc.personId;
  const tagFilter = loc.tag;
  // Filters live in the URL so Back undoes them and a filtered view can be bookmarked.
  const go = (next: Partial<Route>) => { location.hash = buildHash({ ...loc, ...next }); };
  const setPersonId = (id: number | null) => go({ personId: id });
  const [tz, setTz] = useState(DEFAULT_TZ);
  const [presets, setPresets] = useState<PresetId[] | null>(null);
  const [people, setPeople] = useState<Person[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [hidden, setHidden] = useState<api.Hidden>({ upcomingWeek: 0, someday: 0 });
  const [now, setNow] = useState(new Date());
  const entryRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => api.setUnauthorizedHandler(() => setAuthed(false)), []);
  useEffect(() => {
    const on = () => setLoc(parseHash(location.hash));
    addEventListener('hashchange', on);
    return () => removeEventListener('hashchange', on);
  }, []);

  const refresh = useCallback(async () => {
    if (!authed) return;
    setNow(new Date());
    const view = route === 'settings' ? 'now' : route;
    try {
      const [list, ppl] = await Promise.all([api.getTasks(view, personId, tagFilter), api.getPeople()]);
      setTasks(list.tasks);
      setHidden(list.hidden);
      setPeople(ppl);
    } catch { /* 401 handled globally; keep last data otherwise */ }
  }, [authed, route, personId, tagFilter]);

  useEffect(() => { if (authed) api.getConfig().then((c) => { setTz(c.tz); setPresets(c.presets); }).catch(() => {}); }, [authed]);
  useEffect(() => {
    refresh();
    const id = setInterval(refresh, 30000);
    addEventListener('focus', refresh);
    return () => { clearInterval(id); removeEventListener('focus', refresh); };
  }, [refresh]);

  if (!authed) return <div class="shell"><Login onDone={() => setAuthed(true)} /></div>;

  const count = route === 'now' ? tasks.length : null;
  return (
    <AppContext.Provider value={{
      people, presets,
      filterTag: (name) => go({ tag: name, view: route === 'settings' ? 'now' : route }),
      filterPerson: (id) => go({ personId: id, view: route === 'settings' ? 'now' : route }),
    }}>
    <div class="shell">
      <KeyboardNav />
      <ToastHost />
      <header class="top">
        <div class="brand">TodoTwo</div>
        <nav class="tabs" aria-label="Views">
          {VIEWS.map((v) => (
            <a key={v.id} href={buildHash({ ...loc, view: v.id })} class={route === v.id ? 'on' : ''} aria-current={route === v.id ? 'page' : undefined}>
              {v.label}{v.id === 'now' && count !== null ? <span class="count">{count}</span> : null}
              {v.id === 'someday' && hidden.someday ? <span class="count">{hidden.someday}</span> : null}
            </a>
          ))}
          <a href="#/settings" class={route === 'settings' ? 'on' : ''}>People</a>
        </nav>
        <div class="filters">
          <PeopleFilter people={people} selected={personId} onSelect={setPersonId} />
          {tagFilter && (
            <button type="button" class="pill on tag-filter" aria-label={`Clear #${tagFilter} filter`} onClick={() => go({ tag: null })}>
              #{tagFilter} <span aria-hidden="true">×</span>
            </button>
          )}
        </div>
      </header>
      <main>
        {route !== 'settings' && route !== 'done' && (
          <EntryField people={people} now={now} tz={tz} onAdded={refresh} inputRef={entryRef} />
        )}
        {route === 'now' && <NowView tasks={tasks} hidden={hidden} now={now} tz={tz} onChanged={refresh} />}
        {route === 'upcoming' && <UpcomingView tasks={tasks} now={now} tz={tz} onChanged={refresh} />}
        {route === 'someday' && <SomedayView tasks={tasks} now={now} tz={tz} onChanged={refresh} />}
        {route === 'done' && <DoneView tasks={tasks} now={now} tz={tz} onChanged={refresh} />}
        {route === 'settings' && <SettingsView people={people} onChanged={refresh} />}
      </main>
    </div>
    </AppContext.Provider>
  );
}
