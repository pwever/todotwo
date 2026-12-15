import type { Person } from '../../src/shared/types';

export function PeopleFilter({ people, selected, onSelect }: { people: Person[]; selected: number | null; onSelect: (id: number | null) => void }) {
  return (
    <div class="people-filter" role="group" aria-label="Filter by person">
      <button class={`pill ${selected === null ? 'on' : ''}`} aria-pressed={selected === null} onClick={() => onSelect(null)}>Everyone</button>
      {people.map((p) => (
        <button key={p.id} class={`pill person ${selected === p.id ? 'on' : ''}`} aria-pressed={selected === p.id}
          style={selected === p.id ? { background: p.color, borderColor: p.color } : undefined}
          onClick={() => onSelect(selected === p.id ? null : p.id)}>
          <span class="dot" style={{ background: p.color }} aria-hidden="true" />{p.name}
        </button>
      ))}
    </div>
  );
}
