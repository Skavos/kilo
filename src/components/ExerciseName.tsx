import { splitName } from '../design/rim';

/** „Brustpresse“ with its device small behind it, the same in every list */
export function ExerciseName({ name, isQuiet = false }: { name: string; isQuiet?: boolean }) {
  const { name: short, device } = splitName(name);
  return (
    <>
      <b className={`mr-0.5 text-[1.0625rem] break-words hyphens-auto [hyphenate-limit-chars:13_5_5] ${isQuiet ? 'font-normal text-ink-2' : ''}`}>{short}</b>
      {/* A real space: without it both are one word, and it is cut in the middle */}
      {device && ' '}
      {device && <small className="text-[max(13px,0.8125rem)] font-normal text-ink-2">{device}</small>}
    </>
  );
}
