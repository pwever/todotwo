import { createContext } from 'preact';
import type { Person } from '../src/shared/types';
import type { PresetId } from '../src/shared/presets';

export type AppCtx = {
  people: Person[];
  presets: PresetId[] | null;
  /** Narrow the current view to one tag (row tag chips call this). */
  filterTag?: (name: string) => void;
  /** Narrow the current view to one person (row avatars call this). */
  filterPerson?: (id: number) => void;
};
export const AppContext = createContext<AppCtx>({ people: [], presets: null });
