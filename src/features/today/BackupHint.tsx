import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../db/database';
import { isBackupDue } from '../../engine/backupHint';

/**
 * Shown only below a finished workout, never before one. Leads to Tresor, which saves all own apps
 * in one file and writes the date back.
 */
export function BackupHint({ completedSessions }: { completedSessions: number }) {
  // Tresor writes from outside, which a live query does not notice: look again on coming back.
  const [visits, setVisits] = useState(0);
  useEffect(() => {
    const onVisible = () => document.visibilityState === 'visible' && setVisits((n) => n + 1);
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, []);
  const settings = useLiveQuery(() => db.settings.get('default'), [visits]);
  if (!settings || !isBackupDue({ ...settings, completedSessions })) return null;

  return (
    <div className="mt-5 pl-3 border-l-[3px] border-ink">
      <p className="text-[0.9375rem] leading-snug text-ink-2">
        {settings.lastBackupAt ? 'Letzte Sicherung vor über einem Monat.' : 'Deine Trainings liegen nur auf diesem Handy.'}
      </p>
      <div className="flex flex-wrap gap-x-6 text-[0.9375rem]">
        <a href="/Tresor/" target="_blank" rel="noopener" className="btn-text min-h-[48px] inline-flex items-center">
          Alles sichern
        </a>
        <button
          type="button"
          onClick={() => void db.settings.update('default', { backupSnoozedAt: new Date().toISOString() })}
          className="btn-text min-h-[48px]"
        >
          Hinweis ausblenden
        </button>
      </div>
    </div>
  );
}
