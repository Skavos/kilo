interface SetCheckProps {
  done: boolean;
  isFocus: boolean;
}

/**
 * Tick for one set: a plate seen from the front. Round, so it never looks like a number field.
 * Open = thin steel rim, next = thick rim in the colour of the day, done = full colour.
 * The motion is a transition (see .set-check), so it plays only when the state really changes.
 */
export function SetCheck({ done, isFocus }: SetCheckProps) {
  const next = isFocus && !done;
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 36 36"
      width={36}
      height={36}
      data-done={done}
      className="set-check"
    >
      <circle
        cx="18"
        cy="18"
        r={next ? 16.5 : 17}
        fill="var(--color-ground)"
        stroke={next ? 'var(--tag)' : 'var(--color-steel)'}
        strokeWidth={next ? 3 : 1.5}
      />
      <circle className="set-check-fill" cx="18" cy="18" r="18" fill="var(--tag)" />
      <path
        className="set-check-mark"
        d="M11 18.6l4.8 4.8L25.2 13.4"
        pathLength={1}
        fill="none"
        stroke="var(--on-tag)"
        strokeWidth="3.5"
      />
    </svg>
  );
}
