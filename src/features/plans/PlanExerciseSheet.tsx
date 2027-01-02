import { useState } from 'react';
import { Choice } from '../../components/Choice';
import { FieldIssue } from '../../components/FieldIssue';
import { NumberField } from '../../components/NumberField';
import { Sheet } from '../../components/Sheet';
import { Glyph } from '../../design/Glyph';
import { repRangeIssue, repRangesFor, setChoicesFor } from '../../engine/planEdit';
import { planWarmups, startWeightKg } from '../../engine/startWeight';
import {
  PROGRESSION_MODE_HINTS,
  PROGRESSION_MODE_LABELS,
  type Exercise,
  type PlanDayExercise,
  type ProgressionMode,
} from '../../types/domain';

interface PlanExerciseSheetProps {
  pe: PlanDayExercise;
  exercise: Exercise;
  /** What comes by itself as long as nobody chose */
  warmups: number;
  onChange: (patch: Partial<PlanDayExercise>) => void;
  onReplace: () => void;
  onRemove: () => void;
  onClose: () => void;
}

const HEAD = 'mt-4 mb-1.5 font-bold';
const NOTE = 'mt-1.5 text-[0.9375rem] leading-snug text-ink-2';

/** One exercise in the plan. Sets and repetitions are up front, the rest is behind „Mehr“. Every change is saved at once. */
export function PlanExerciseSheet({ pe, exercise, warmups, onChange, onReplace, onRemove, onClose }: PlanExerciseSheetProps) {
  const [more, setMore] = useState(false);
  // Typed one after the other, saved once both fit together
  const [typed, setTyped] = useState<{ repMin: number; repMax: number } | null>(null);
  const range = typed ?? pe;
  const issue = repRangeIssue(range.repMin, range.repMax);
  const setRange = (repMin: number, repMax: number) => {
    const fits = !repRangeIssue(repMin, repMax);
    setTyped(fits ? null : { repMin, repMax });
    if (fits) onChange({ repMin, repMax });
  };
  const recommended: ProgressionMode = exercise.isCompound ? 'dynamic_dp' : 'standard_dp';
  const onlyWarmup = pe.targetSets === 0;

  return (
    <Sheet
      title={exercise.name}
      onClose={onClose}
      footer={
        <button type="button" onClick={onClose} className="btn-primary mb-1 w-full min-h-[60px] text-[1.0625rem]">
          Fertig
        </button>
      }
    >
      <div className="px-4 pb-4">
        <h3 className={HEAD.replace('mt-4', 'mt-2')}>Sätze</h3>
        <Choice
          label="Sätze"
          value={onlyWarmup ? undefined : pe.targetSets}
          options={setChoicesFor(pe.targetSets).map((n) => ({ value: n, label: n }))}
          onChange={(targetSets) => onChange({ targetSets })}
        />
        {onlyWarmup && <p className={NOTE}>Ohne Sätze dient die Übung nur zum Aufwärmen.</p>}

        {!onlyWarmup && (
          <>
            <h3 className={HEAD}>Wiederholungen</h3>
            <Choice
              label="Wiederholungen"
              value={typed ? undefined : `${pe.repMin} bis ${pe.repMax}`}
              options={repRangesFor(pe).map(([a, b]) => ({ value: `${a} bis ${b}`, label: `${a} bis ${b}` }))}
              onChange={(text) => {
                const [a, b] = text.split(' bis ').map(Number);
                setRange(a, b);
              }}
            />
          </>
        )}

        <div className="tiles mt-5">
          <button type="button" onClick={onReplace}>
            <Glyph name="swap" size={20} />
            Ersetzen
          </button>
          <button type="button" onClick={onRemove}>
            <Glyph name="trash" size={20} />
            Entfernen
          </button>
          <button type="button" aria-expanded={more} onClick={() => setMore(!more)} >
            <Glyph name="more" size={20} />
            Mehr
          </button>
        </div>

        {more && (
          <div>
            {!onlyWarmup && (
              <>
                <div className="pair mt-4">
                  <label>
                    <span className="mb-1.5 block font-bold">Wiederholungen von</span>
                    <NumberField value={range.repMin} min={1} max={50} onCommit={(n) => setRange(n, range.repMax)} />
                  </label>
                  <label className="flex flex-col justify-end">
                    <span className="mb-1.5 block font-bold">bis</span>
                    <NumberField value={range.repMax} min={1} max={50} onCommit={(n) => setRange(range.repMin, n)} />
                  </label>
                </div>
                {issue && (
                  <div className="mt-1.5">
                    <FieldIssue text={`${issue} Es gilt weiter ${pe.repMin} bis ${pe.repMax}.`} />
                  </div>
                )}

                <h3 className={HEAD}>Reserve</h3>
                <Choice
                  label="Reserve"
                  value={pe.targetRir}
                  options={[0, 1, 2, 3, 4, 5].map((n) => ({ value: n, label: n }))}
                  onChange={(targetRir) => onChange({ targetRir })}
                />
                <p className={NOTE}>So viele Wiederholungen wären am Ende des Satzes noch gegangen.</p>

                <label className="block">
                  <span className={`block ${HEAD}`}>Wann das Gewicht steigt</span>
                  <select
                    value={pe.progressionMode}
                    onChange={(e) => onChange({ progressionMode: e.target.value as ProgressionMode })}
                    className="field pick"
                  >
                    {(Object.keys(PROGRESSION_MODE_LABELS) as ProgressionMode[]).map((mode) => (
                      <option key={mode} value={mode}>
                        {PROGRESSION_MODE_LABELS[mode]}
                        {mode === recommended ? ' (empfohlen)' : ''}
                      </option>
                    ))}
                  </select>
                </label>
                <p className={NOTE}>{PROGRESSION_MODE_HINTS[pe.progressionMode]}</p>

                <label className="mt-4 flex items-center justify-between gap-3">
                  <span className="font-bold">Pause in Sekunden</span>
                  <span className="w-[92px] shrink-0">
                    <NumberField
                      value={pe.defaultRestSec ?? exercise.defaultRestSec}
                      min={15}
                      max={600}
                      step={15}
                      onCommit={(n) => onChange({ defaultRestSec: n })}
                    />
                  </span>
                </label>
              </>
            )}

            <h3 className={HEAD}>Aufwärmsätze</h3>
            <Choice
              label="Aufwärmsätze"
              value={warmups}
              options={[0, 1, 2].map((n) => ({ value: n, label: n }))}
              onChange={(n) => {
                if (n === warmups) return;
                const forKg = pe.initialWeightKg ?? startWeightKg(exercise);
                onChange({
                  warmupSets: planWarmups(exercise, forKg, n),
                  noWarmup: n === 0,
                  // They keep their share of this weight, so it has to stand next to them
                  ...(pe.initialWeightKg === undefined ? { initialWeightKg: forKg, startIsGuess: true } : {}),
                });
              }}
            />
            {!onlyWarmup && (
              <button type="button" onClick={() => onChange({ targetSets: 0 })} className="btn-secondary mt-4 w-full min-h-[52px]">
                Nur zum Aufwärmen
              </button>
            )}
          </div>
        )}
      </div>
    </Sheet>
  );
}
