import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Hint } from '../../components/Hint';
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
    <div className="mt-4">
      <Hint
        action={{ label: 'Sicherung ansehen', run: onOpenSettings }}
        onClose={() => void db.settings.update('default', { backupSnoozedAt: new Date().toISOString() })}
      >
        {settings.lastBackupAt ? 'Letzte Sicherung vor über einem Monat.' : 'Deine Trainings liegen nur auf diesem Handy.'}
      </Hint>
    </div>
  );
}
