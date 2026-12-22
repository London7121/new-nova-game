import { REGION_SIZE, tileIndex } from '@afterworld/shared';

/**
 * Starter claims (product decisions P5, P6). Claims sit on a fixed grid of
 * slots: 5 × 5 tiles, starting at local 1, 9, 17 and 25, so neighbouring
 * claims are always at least 3 tiles apart, also across region borders. A slot
 * is a unique (region, slot index) pair, which lets the database settle races.
 */
export const CLAIM_SIZE = 5;
export const CLAIM_GAP = 3;
const SLOT_STARTS = [1, 9, 17, 25] as const;
export const SLOTS_PER_REGION = SLOT_STARTS.length * SLOT_STARTS.length;

/** Terrain letters a claim may not contain. */
const BLOCKED_TERRAIN = new Set(['W', 'M']);
/** Highest tile hazard allowed inside a starter claim. */
export const CLAIM_MAX_HAZARD = 1;

export interface SlotOrigin {
  localX: number;
  localY: number;
}

export function slotOrigin(slot: number): SlotOrigin {
  if (!Number.isInteger(slot) || slot < 0 || slot >= SLOTS_PER_REGION) {
    throw new RangeError(`Invalid claim slot: ${slot}`);
  }
  return {
    localX: SLOT_STARTS[slot % SLOT_STARTS.length] ?? 1,
    localY: SLOT_STARTS[Math.floor(slot / SLOT_STARTS.length)] ?? 1,
  };
}

/** Local coordinates of every tile in a slot, row-major. */
export function slotTiles(slot: number): SlotOrigin[] {
  const { localX, localY } = slotOrigin(slot);
  const tiles: SlotOrigin[] = [];
  for (let dy = 0; dy < CLAIM_SIZE; dy += 1) {
    for (let dx = 0; dx < CLAIM_SIZE; dx += 1)
      tiles.push({ localX: localX + dx, localY: localY + dy });
  }
  return tiles;
}

/** The deposit sits in the middle of the claim. */
export function slotDeposit(slot: number): SlotOrigin {
  const { localX, localY } = slotOrigin(slot);
  const middle = Math.floor(CLAIM_SIZE / 2);
  return { localX: localX + middle, localY: localY + middle };
}

/** True when every tile of the slot is dry, walkable and gentle. */
export function slotIsSuitable(slot: number, terrain: string, hazard: string): boolean {
  return slotTiles(slot).every(({ localX, localY }) => {
    const i = tileIndex(localX, localY);
    return !BLOCKED_TERRAIN.has(terrain[i] ?? 'W') && Number(hazard[i] ?? '9') <= CLAIM_MAX_HAZARD;
  });
}

/** Squared distance from the world's centre tile to a slot's centre, in tiles. */
export function slotDistance(regionX: number, regionY: number, slot: number): number {
  const deposit = slotDeposit(slot);
  const centre = Math.floor(REGION_SIZE / 2);
  const dx = regionX * REGION_SIZE + deposit.localX - centre;
  const dy = regionY * REGION_SIZE + deposit.localY - centre;
  return dx * dx + dy * dy;
}

/** Slots of a region ordered nearest to the world centre first (ties by slot index). */
export function slotsByDistance(regionX: number, regionY: number): number[] {
  return Array.from({ length: SLOTS_PER_REGION }, (_, slot) => slot).sort(
    (a, b) => slotDistance(regionX, regionY, a) - slotDistance(regionX, regionY, b) || a - b,
  );
}
