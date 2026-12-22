const DAY_MS = 86_400_000;
const EVERY_DAYS = 30;

/** A quiet reminder once a month at most; without any backup yet, only when there is something to lose. */
export function isBackupDue(
  input: { lastBackupAt?: string; backupSnoozedAt?: string; completedSessions: number },
  now: Date = new Date()
): boolean {
  const older = (iso: string) => now.getTime() - new Date(iso).getTime() > EVERY_DAYS * DAY_MS;
  if (input.backupSnoozedAt && !older(input.backupSnoozedAt)) return false;
  return input.lastBackupAt ? older(input.lastBackupAt) : input.completedSessions >= 5;
}
