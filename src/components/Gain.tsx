import { Glyph } from '../design/Glyph';

/**
 * „+10 kg“, „+1 Wdh.“, „5 kg weniger Hilfe“ (records.ts) with an arrow up, in the colour of what there is more of.
 * Said aloud it stays as it is written.
 */
export function Gain({ text, isRecord = false, className = '' }: { text?: string; isRecord?: boolean; className?: string }) {
  if (!text && !isRecord) return null;
  const isPlus = text?.startsWith('+');
  return (
    <span className={`gain ${isRecord ? 'is-record' : text?.includes('Wdh.') ? 'is-reps' : ''} ${className}`}>
      <span className="sr-only">{[isRecord && 'Rekord', text].filter(Boolean).join(' ')}</span>
      <span aria-hidden="true" className="contents">
        {isRecord && <span className={text ? 'mr-[0.35em]' : ''}>Rekord</span>}
        {text && (
          <>
            {isPlus && <Glyph name="up" size="0.9em" weight={3.2} />}
            {text.replace('+', '')}
          </>
        )}
      </span>
    </span>
  );
}
