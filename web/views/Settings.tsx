import { useState } from 'preact/hooks';
import type { Person } from '../../src/shared/types';
import * as api from '../api';
import { showToast } from '../components/Toast';

export const PERSON_COLORS = ['#2557D6', '#246245', '#8A4B12', '#55338C', '#8A2C4A', '#1B1B18'];

function Swatches({ value, onPick, who }: { value: string; onPick: (c: string) => void; who?: string }) {
  return (
    <div class="swatches" role="group" aria-label="Colour">
      {PERSON_COLORS.map((c) => (
        <button key={c} type="button" class={`swatch ${c === value ? 'on' : ''}`} style={{ background: c }}
          aria-label={who ? `${who} colour ${c}` : `Colour ${c}`} aria-pressed={c === value} onClick={() => onPick(c)} />
      ))}
    </div>
  );
}

function PersonRow({ person, onChanged }: { person: Person; onChanged: () => void }) {
  const [name, setName] = useState(person.name);
  const [email, setEmail] = useState(person.email ?? '');
  const save = async (patch: Partial<Person>) => {
    try { await api.updatePerson(person.id, patch); } catch { showToast('Couldn’t save that.'); }
    onChanged();
  };
  return (
    <li class="settings-row">
      <input aria-label={`${person.name}'s name`} value={name} onInput={(e) => setName((e.target as HTMLInputElement).value)}
        onBlur={() => name.trim() && name !== person.name && save({ name: name.trim() })} />
      <input aria-label={`${person.name}'s email`} type="email" placeholder="email for the daily digest" value={email}
        onInput={(e) => setEmail((e.target as HTMLInputElement).value)}
        onBlur={() => email !== (person.email ?? '') && save({ email: email.trim() || null })} />
      <Swatches value={person.color} who={person.name} onPick={(c) => save({ color: c })} />
      <button type="button" class="chip" onClick={async () => { await api.deletePerson(person.id).catch(() => {}); onChanged(); }}>Remove</button>
    </li>
  );
}

export function SettingsView({ people, onChanged }: { people: Person[]; onChanged: () => void }) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [color, setColor] = useState(PERSON_COLORS[people.length % PERSON_COLORS.length]);
  async function add(e: Event) {
    e.preventDefault();
    if (!name.trim()) return;
    try {
      await api.addPerson(name.trim(), color, email.trim() || null);
      setName(''); setEmail('');
    } catch (err) {
      showToast(err instanceof api.ApiError && err.status === 409 ? `${name} is already on the list.` : 'Couldn’t add that person.');
    }
    onChanged();
  }
  return (
    <div class="view">
      <div class="card settings">
        <h2 class="section" style={{ padding: 0 }}>People</h2>
        <p class="muted small" style={{ margin: 0 }}>Type @name in a task to assign it. Everyone sees the shared list.</p>
        <ul class="rows" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {people.map((p) => <PersonRow key={p.id} person={p} onChanged={onChanged} />)}
        </ul>
        <form class="settings-row" onSubmit={add}>
          <label for="new-person" class="sr-only">Name</label>
          <input id="new-person" placeholder="Name" value={name} onInput={(e) => setName((e.target as HTMLInputElement).value)} />
          <label for="new-email" class="sr-only">Email</label>
          <input id="new-email" type="email" placeholder="Email (optional)" value={email} onInput={(e) => setEmail((e.target as HTMLInputElement).value)} />
          <Swatches value={color} onPick={setColor} />
          <button type="submit" class="primary">Add person</button>
        </form>
      </div>
    </div>
  );
}
