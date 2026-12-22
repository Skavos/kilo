import { describe, expect, it } from 'vitest';
import { readBackupFile } from '../fitnotesImport';

describe('readBackupFile', () => {
  const own = { schemaVersion: 1, exercises: [], plans: [], planDays: [] };
  it('takes an own backup and the Kilo part of a common one', () => {
    expect(readBackupFile(JSON.stringify(own))).toEqual(own);
    expect(readBackupFile(JSON.stringify({ format: 'tresor-sicherung', version: 1, apps: { kilo: own } }))).toEqual(own);
  });
  it('finds nothing in a common backup without Kilo', () => {
    expect(readBackupFile('{"format":"tresor-sicherung","apps":{}}')).toBeUndefined();
  });
});
