/** Creation XP at which each level starts (product decision P8). Level 1 starts at 0. */
export const LEVEL_THRESHOLDS = [0, 100, 300, 700, 1500, 3000, 6000] as const;
export const MAX_LEVEL = LEVEL_THRESHOLDS.length;

export function levelForXp(xp: number): number {
  let level = 1;
  LEVEL_THRESHOLDS.forEach((threshold, index) => {
    if (xp >= threshold) level = index + 1;
  });
  return level;
}

export function levelBounds(level: number): { startXp: number; nextXp: number | null } {
  const index = Math.min(Math.max(level, 1), MAX_LEVEL) - 1;
  return { startXp: LEVEL_THRESHOLDS[index] ?? 0, nextXp: LEVEL_THRESHOLDS[index + 1] ?? null };
}
