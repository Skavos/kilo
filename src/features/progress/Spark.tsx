const W = 72;
const H = 30;

/** The way of an exercise in one stroke, over real time. What it is worth stands next to it in words */
export function Spark({ values, falls = false }: { values: readonly { at: number; value: number }[]; falls?: boolean }) {
  if (values.length < 2) return <span aria-hidden="true" style={{ width: W }} />;
  const all = values.map((v) => v.value);
  const [low, high] = [Math.min(...all), Math.max(...all)];
  const [from, to] = [values[0].at, values[values.length - 1].at];
  const x = (at: number) => 3 + ((at - from) / (to - from || 1)) * (W - 9);
  const y = (v: number) => {
    const share = high === low ? 0.5 : (v - low) / (high - low);
    return 4 + (falls ? share : 1 - share) * (H - 8);
  };
  const last = values[values.length - 1];
  return (
    <svg aria-hidden="true" width={W} height={H} viewBox={`0 0 ${W} ${H}`} className="block shrink-0">
      <path
        d={`M${values.map((v) => `${x(v.at).toFixed(1)} ${y(v.value).toFixed(1)}`).join('L')}`}
        fill="none"
        stroke="var(--color-steel)"
        strokeWidth="2"
        strokeLinejoin="round"
        strokeLinecap="round"
      />
      <circle cx={x(last.at)} cy={y(last.value)} r="3.5" fill="var(--color-ink)" />
    </svg>
  );
}
