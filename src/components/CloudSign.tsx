import { cloudSign } from '../engine/cloud';
import { useCloud } from '../services/cloudSync';

const SHAPES = {
  sync: ['M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8', 'M21 3v5h-5', 'M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16', 'M8 16H3v5'],
  ok: ['m17 15-5.5 5.5L9 18', 'M5.516 16.07A7 7 0 1 1 15.71 8h1.79a4.5 4.5 0 0 1 3.501 7.327'],
  off: ['M10.94 5.274A7 7 0 0 1 15.71 10h1.79a4.5 4.5 0 0 1 4.222 6.057', 'M18.796 18.81A4.5 4.5 0 0 1 17.5 19H9A7 7 0 0 1 5.79 5.78', 'm2 2 20 20'],
};

/** Next to the gear: is everything in Nextcloud? A tap leads to the settings, where it says so in words. */
export function CloudSign({ onOpen, className = '' }: { onOpen: () => void; className?: string }) {
  const sign = cloudSign(useCloud());
  if (!sign) return null;
  return (
    <button type="button" aria-label={sign.label} onClick={onOpen} data-cloud={sign.shape} className={`flex h-12 w-12 shrink-0 items-center justify-center ${className}`}>
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={sign.shape === 'sync' ? 'motion-safe:animate-spin' : ''}>
        {SHAPES[sign.shape].map((d) => <path key={d} d={d} />)}
      </svg>
    </button>
  );
}
