import type { BuildingCode, HomeResponse, ResourceAmounts, ResourceCode } from '@afterworld/shared';

/** One glyph per building, readable at small sizes. */
export const BUILDING_GLYPHS: Readonly<Record<BuildingCode, string>> = {
  WAYFINDER_BEACON: '✦',
  FLUX_GENERATOR: '⚡',
  DEPOT: '▣',
  MATTER_EXTRACTOR: '⛏',
};

export const DEPOSIT_GLYPH = '◆';

/** Short labels for amounts in compact places. */
export const RESOURCE_SHORT: Readonly<Record<ResourceCode, string>> = {
  MATTER: 'M',
  ENERGY: 'E',
  CRYSTAL: 'C',
  DATA: 'D',
  RELIC: 'R',
};

/** `m:ss` (or `h:mm:ss`) until a moment; never negative. */
export function formatCountdown(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = String(total % 60).padStart(2, '0');
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`;
}

/** `5 min`, `30 s`: build times in the catalog. */
export function formatSeconds(seconds: number, units: { s: string; min: string }): string {
  return seconds < 60 ? `${seconds} ${units.s}` : `${Math.round(seconds / 60)} ${units.min}`;
}

export function balancesOf(home: HomeResponse): Record<ResourceCode, number> {
  const result = { MATTER: 0, ENERGY: 0, CRYSTAL: 0, DATA: 0, RELIC: 0 };
  for (const r of home.inventory.resources) result[r.code] = r.quantity;
  return result;
}

export function canAfford(cost: ResourceAmounts, balances: Record<ResourceCode, number>): boolean {
  return (Object.entries(cost) as [ResourceCode, number][]).every(
    ([code, n]) => balances[code] >= n,
  );
}

export function formatAmounts(amounts: ResourceAmounts): string {
  return (Object.entries(amounts) as [ResourceCode, number][])
    .map(([code, n]) => `${n} ${RESOURCE_SHORT[code]}`)
    .join(' + ');
}

/** When the next pending job falls due, in epoch ms; null when nothing is pending. */
export function nextDueAt(home: HomeResponse): number | null {
  const times = [
    ...home.buildings.map((b) => (b.completesAt ? Date.parse(b.completesAt) : NaN)),
    home.gatherJob ? Date.parse(home.gatherJob.dueAt) : NaN,
  ].filter((t) => !Number.isNaN(t));
  return times.length > 0 ? Math.min(...times) : null;
}

/** Share of a job done, 0..1, from its start and due times. */
export function progress(startIso: string, dueIso: string, now: number): number {
  const start = Date.parse(startIso);
  const due = Date.parse(dueIso);
  if (due <= start) return 1;
  return Math.min(1, Math.max(0, (now - start) / (due - start)));
}
