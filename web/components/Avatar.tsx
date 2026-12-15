import type { Person } from '../../src/shared/types';

export function Avatar({ person, size = 24 }: { person: Person; size?: number }) {
  return (
    <span class="avatar" role="img" aria-label={person.name} title={person.name}
      style={{ background: person.color, width: size, height: size, fontSize: Math.round(size * 0.45) }}>
      {person.name.slice(0, 1).toUpperCase()}
    </span>
  );
}
