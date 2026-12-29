import type { SetLog } from '../types/domain';
import { formatKgDe } from './progression';

/** A set as it was done: „120 kg × 9, 1 in Reserve“. Nothing about the reserve when nobody entered it */
export function doneSetText({ weightKg, reps, rir }: Pick<SetLog, 'weightKg' | 'reps' | 'rir'>, isBodyweight = false, assisted = false): string {
  const load = isBodyweight && weightKg === 0 ? `${reps} Wdh.` : `${formatKgDe(weightKg)}\u00a0kg${assisted ? ' Hilfe' : ''} ×\u00a0${reps}`;
  return rir === undefined ? load : `${load}, ${rir >= 3 ? '3+' : rir} in Reserve`;
}
