import { describe, expect, it } from 'vitest';
import { cloudCares, cloudSign, cloudText, cloudWhen, readCloudNote } from '../cloud';

const now = new Date(2026, 11, 23, 18, 0);
const at = (d: number, h = 14, m = 20) => new Date(2026, 11, d, h, m).getTime();
const note = (on: boolean, time?: number, message = '') => JSON.stringify({ v: 1, on, apps: time ? { kilo: { at: time, file: 'x' } } : {}, tries: { kilo: { at: 1, problem: message && 'offline', message } } });

describe('Sicherung in Nextcloud (Vermerk von Klarheit)', () => {
  it('liest nur den eigenen Vermerk und hält kaputte aus', () => {
    expect(readCloudNote('kilo', note(true, 5))).toEqual({ on: true, at: 5 });
    expect(readCloudNote('kilo', note(true, 5, 'Kein Netz.'))).toEqual({ on: true, at: 5, trouble: 'Kein Netz.' });
    expect(readCloudNote('andere', note(true, 5, 'Kein Netz.'))).toEqual({ on: true });
    for (const raw of [null, '', '{', 'null', '[]', '{"v":2,"on":true}', '{"v":1,"apps":{"kilo":{"at":"x"}}}', '{"v":1,"on":"ja","apps":null,"tries":7}']) expect(readCloudNote('kilo', raw)).toEqual({ on: false });
  });
  it('sagt, wann', () => {
    expect(cloudWhen(at(23, 9, 5), now)).toBe('heute um 9:05');
    expect(cloudWhen(at(22, 23, 59), now)).toBe('gestern um 23:59');
    expect(cloudWhen(at(3), now)).toBe('am 3. Dezember');
    expect(cloudWhen(new Date(2025, 11, 3).getTime(), now)).toBe('am 3. Dezember 2025');
  });
  it('sagt, wie es steht und was zu tun ist', () => {
    const text = (on: boolean, time?: number, message?: string) => cloudText(readCloudNote('kilo', note(on, time, message)), 'Kilo', 'Nur hier.', now);
    expect(text(false)).toBe('Nur hier. Verbinde Klarheit mit Nextcloud, dann sichert sich Kilo dort von selbst.');
    expect(text(true)).toBe('Nur hier. Die erste Sicherung in Nextcloud kommt gleich.');
    expect(text(true, undefined, 'Kein Netz.')).toBe('Nur hier. Kein Netz.');
    expect(text(true, at(23))).toBe('In Nextcloud gesichert: heute um 14:20. Das geht von selbst.');
    expect(text(true, at(10), 'Kein Netz.')).toBe('In Nextcloud gesichert: am 10. Dezember. Kein Netz.');
    expect(text(false, at(22))).toBe('In Nextcloud gesichert: gestern um 14:20. Klarheit ist nicht mehr mit Nextcloud verbunden.');
  });
  it('zeigt oben ein Symbol, sobald Nextcloud verbunden ist', () => {
    const base = { on: true, at: at(23), saving: false, online: true };
    const sign = (more: object) => cloudSign({ ...base, ...more }, now);
    expect(sign({ on: false })).toBeNull();
    expect(sign({ at: undefined })).toBeNull();
    expect(sign({})).toEqual({ shape: 'ok', label: 'In Nextcloud gesichert: heute um 14:20' });
    expect(sign({ saving: true, trouble: 'Kein Netz.' })?.shape).toBe('sync');
    expect(sign({ online: false })).toEqual({ shape: 'off', label: 'Offline. In Nextcloud gesichert: heute um 14:20' });
    expect(sign({ at: undefined, trouble: 'Kein Netz.' })).toEqual({ shape: 'off', label: 'Noch nicht in Nextcloud gesichert. Kein Netz.' });
  });
  it('erinnert nur, solange Nextcloud es nicht übernimmt', () => {
    expect([{ on: true, at: 5 }, { on: true }, { on: false, at: 5 }, { on: true, at: 5, trouble: 'Kein Netz.' }].map(cloudCares)).toEqual([true, false, false, false]);
  });
});
