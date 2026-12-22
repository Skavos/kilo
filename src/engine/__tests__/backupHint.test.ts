import { describe, expect, it } from 'vitest';
import { isBackupDue } from '../backupHint';

describe('isBackupDue', () => {
  const now = new Date('2026-12-22T18:00:00Z');
  const ago = (days: number) => new Date(now.getTime() - days * 86_400_000).toISOString();
  it('reminds after 30 days and is silent for 30 more once dismissed', () => {
    expect(isBackupDue({ lastBackupAt: ago(31), completedSessions: 9 }, now)).toBe(true);
    expect(isBackupDue({ lastBackupAt: ago(29), completedSessions: 9 }, now)).toBe(false);
    expect(isBackupDue({ lastBackupAt: ago(90), backupSnoozedAt: ago(10), completedSessions: 9 }, now)).toBe(false);
    expect(isBackupDue({ lastBackupAt: ago(90), backupSnoozedAt: ago(31), completedSessions: 9 }, now)).toBe(true);
  });
  it('waits for a few workouts before the first backup', () => {
    expect(isBackupDue({ completedSessions: 4 }, now)).toBe(false);
    expect(isBackupDue({ completedSessions: 5 }, now)).toBe(true);
  });
});
