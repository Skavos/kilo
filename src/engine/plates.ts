export interface PlateBreakdown {
  barWeightKg: number;
  targetWeightKg: number;
  achievableWeightKg: number;
  perSide: { plateKg: number; count: number }[];
  remainderKg: number;
  isBelowBar: boolean;
}

export function calculatePlatesPerSide(
  targetWeightKg: number,
  barWeightKg: number,
  availablePlatesKg: number[]
): PlateBreakdown {
  if (!Number.isFinite(targetWeightKg) || targetWeightKg <= 0) {
    return {
      barWeightKg,
      targetWeightKg: 0,
      achievableWeightKg: 0,
      perSide: [],
      remainderKg: 0,
      isBelowBar: true,
    };
  }

  if (targetWeightKg < barWeightKg) {
    return {
      barWeightKg,
      targetWeightKg,
      achievableWeightKg: barWeightKg,
      perSide: [],
      remainderKg: Number((barWeightKg - targetWeightKg).toFixed(2)),
      isBelowBar: true,
    };
  }

  const sortedPlates = [...availablePlatesKg]
    .filter((p) => Number.isFinite(p) && p > 0)
    .sort((a, b) => b - a);

  let remainingPerSide = (targetWeightKg - barWeightKg) / 2;
  const perSide: { plateKg: number; count: number }[] = [];

  for (const plate of sortedPlates) {
    const count = Math.floor((remainingPerSide + 1e-6) / plate);
    if (count > 0) {
      perSide.push({ plateKg: plate, count });
      remainingPerSide = Math.max(0, remainingPerSide - count * plate);
    }
  }

  const loadedPerSide = perSide.reduce((sum, item) => sum + item.plateKg * item.count, 0);
  const achievableWeightKg = Number((barWeightKg + loadedPerSide * 2).toFixed(2));
  const remainderKg = Number(Math.abs(targetWeightKg - achievableWeightKg).toFixed(2));

  return {
    barWeightKg,
    targetWeightKg,
    achievableWeightKg,
    perSide,
    remainderKg,
    isBelowBar: false,
  };
}
