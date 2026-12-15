import { createContext } from 'preact';
import type { Person } from '../src/shared/types';
import type { PresetId } from '../src/shared/presets';

export type AppCtx = { people: Person[]; presets: PresetId[] | null };
export const AppContext = createContext<AppCtx>({ people: [], presets: null });
