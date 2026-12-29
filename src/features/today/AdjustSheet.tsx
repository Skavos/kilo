import type { ReactNode } from 'react';
import { Choice } from '../../components/Choice';
import { Sheet } from '../../components/Sheet';
import type { ShortDay } from '../../engine/dayLength';
import { listDe } from '../../engine/listDe';
import type { WeekDaySlot } from '../../engine/weekSchedule';
import type { GymProfile } from '../../types/domain';

interface AdjustSheetProps {
  days?: { slots: WeekDaySlot[]; current: number; onMove: (slot: WeekDaySlot) => void };
  later: { id: string; label: string; on: boolean; onPick: () => void }[];
  short?: { plan: ShortDay; leftOut: string[]; on: boolean; onChange: (on: boolean) => void };
  deload: {
    value: 'off' | 'once' | 'week';
    until?: string;
    onceLabel: string;
    allowsWeek: boolean;
    onChange: (to: 'off' | 'once' | 'week') => void;
  };
  gym?: { value: string; all: GymProfile[]; onChange: (id: string) => void };
  onClose: () => void;
}

function Part({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  return (
    <section className="pt-4">
      <h3 className="mb-1.5 font-semibold">{title}</h3>
      {children}
      {note && <p className="mt-1.5 text-[0.9375rem] leading-snug text-ink-2">{note}</p>}
    </section>
  );
}

/** What is different about this one workout. The plan itself stays as it is. */
export function AdjustSheet({ days, later, short, deload, gym, onClose }: AdjustSheetProps) {
  return (
    <Sheet
      title="Anpassen"
      subtitle="Der Plan bleibt, wie er ist"
      onClose={onClose}
      footer={
        <button type="button" onClick={onClose} className="btn-primary mb-1 w-full min-h-[60px] text-[1.0625rem]">
          Fertig
        </button>
      }
    >
      <div className="px-4 pb-4">
        {days && (
          <Part
            title="Tag"
            note={days.slots.some((s) => s.planDay && s.weekday !== days.current) ? 'Ist der Tag belegt, tauschen beide.' : undefined}
          >
            <Choice
              label="Tag"
              value={days.current}
              options={days.slots.map((s) => ({
                value: s.weekday,
                label: s.weekdayLabel,
                sub: s.planDay ? s.shortLabel : 'frei',
              }))}
              onChange={(weekday) => {
                const target = days.slots.find((s) => s.weekday === weekday);
                if (target && weekday !== days.current) days.onMove(target);
              }}
            />
          </Part>
        )}
        {later.length > 0 && (
          <Part title="Kommt erst nächste Woche">
            <div className="tiles">
              {later.map((l) => (
                <button
                  key={l.id}
                  type="button"
                  onClick={() => {
                    l.onPick();
                    onClose();
                  }}
                >
                  {l.label}
                </button>
              ))}
            </div>
          </Part>
        )}
        {short && (
          <Part
            title="Wenig Zeit"
            note={
              short.on
                ? [short.leftOut.length > 0 && `Ohne ${listDe(short.leftOut)}`, short.plan.fewerSets && 'mit weniger Sätzen']
                    .filter(Boolean)
                    .join(', ')
                    .replace(/^m/, 'M')
                : undefined
            }
          >
            <Choice
              label="Wenig Zeit"
              value={short.on}
              options={[
                { value: false, label: 'Aus' },
                { value: true, label: `${short.plan.minutes} Minuten` },
              ]}
              onChange={short.onChange}
            />
          </Part>
        )}
        <Part
          title="Entlastung"
          note={
            deload.until
              ? `Bis ${deload.until}, danach geht es normal weiter.`
              : deload.value === 'once'
                ? 'Etwa halb so viele Sätze und etwas weniger Gewicht.'
                : undefined
          }
        >
          <Choice
            label="Entlastung"
            value={deload.value}
            options={[
              { value: 'off' as const, label: 'Aus' },
              ...(deload.value === 'week' ? [] : [{ value: 'once' as const, label: deload.onceLabel }]),
              ...(deload.allowsWeek ? [{ value: 'week' as const, label: '7 Tage' }] : []),
            ]}
            onChange={deload.onChange}
          />
        </Part>
        {gym && (
          <Part title="Studio">
            {gym.all.length <= 3 ? (
              <Choice
                label="Studio"
                value={gym.value}
                options={gym.all.map((g) => ({ value: g.id, label: g.name }))}
                onChange={gym.onChange}
              />
            ) : (
              <select aria-label="Studio" value={gym.value} onChange={(e) => gym.onChange(e.target.value)} className="field">
                {gym.all.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name}
                  </option>
                ))}
              </select>
            )}
          </Part>
        )}
      </div>
    </Sheet>
  );
}
