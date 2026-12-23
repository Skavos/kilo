import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../db/database';
import { isBackupDue } from '../../engine/backupHint';
import { cloudCares } from '../../engine/cloud';
import { useCloud } from '../../services/cloudSync';

/**
 * Shown only below a finished workout, never before one. Leads to the settings: save a file there, or
 * read how Klarheit brings everything into Nextcloud. Once it does, this hint stays away on its own.
 */
export function BackupHint({ completedSessions, onOpenSettings }: { completedSessions: number; onOpenSettings: () => void }) {
  // Klarheit's page writes the date from outside, which a live query does not notice: look again on coming back.
  const [visits, setVisits] = useState(0);
  useEffect(() => {
    const onVisible = () => document.visibilityState === 'visible' && setVisits((n) => n + 1);
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, []);
  const settings = useLiveQuery(() => db.settings.get('default'), [visits]);
  const cloud = useCloud();
  if (!settings || cloudCares(cloud) || !isBackupDue({ ...settings, completedSessions })) return null;

  return (
    <div className="mt-4 pt-3 border-t border-line flex items-start justify-between gap-2">
      <div className="min-w-0 text-[0.9375rem] leading-snug text-ink-2">
        <p>{settings.lastBackupAt ? 'Letzte Sicherung vor über einem Monat.' : 'Deine Trainings liegen nur auf diesem Handy.'}</p>
        <button type="button" onClick={onOpenSettings} className="btn-text min-h-[48px] inline-flex items-center">
          Sicherung ansehen
        </button>
      </div>
      <button
          type="button"
          aria-label="Hinweis ausblenden"
          onClick={() => void db.settings.update('default', { backupSnoozedAt: new Date().toISOString() })}
          className="w-12 h-12 -mt-3 -mr-3 shrink-0 flex items-center justify-center text-ink-2"
        >
          <X className="w-5 h-5" />
        </button>
    </div>
  );
}
