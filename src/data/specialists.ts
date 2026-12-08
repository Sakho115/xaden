import {
  BUILTIN_SPECIALISTS,
  BUILTIN_SPECIALIST_ORDER,
  createInitialSpecialistStats,
} from '../core/specialists';
import type { SpecialistView } from '../types';

export const SPECIALIST_ORDER = BUILTIN_SPECIALIST_ORDER;
export const SPECIALISTS = BUILTIN_SPECIALISTS;

export function buildDefaultSpecialistViews(): Record<string, SpecialistView> {
  const stats = createInitialSpecialistStats();
  const out: Record<string, SpecialistView> = {};
  for (const id of Object.keys(BUILTIN_SPECIALISTS)) {
    out[id] = {
      ...BUILTIN_SPECIALISTS[id],
      stats: stats[id],
    };
  }
  return out;
}
