import { REGION_SIZE, type BuildingCode, type BuildingView } from '@afterworld/shared';

import type { Prisma } from '../generated/prisma/client.js';

/** Prisma include that gives everything a BuildingView needs. */
export const BUILDING_VIEW_INCLUDE = {
  definition: { select: { code: true } },
  tile: {
    select: { localX: true, localY: true, region: { select: { regionX: true, regionY: true } } },
  },
  jobs: {
    where: { jobType: 'CONSTRUCTION', status: 'PENDING' },
    select: { dueAt: true },
    take: 1,
  },
} satisfies Prisma.BuildingInclude;

export type BuildingWithView = Prisma.BuildingGetPayload<{ include: typeof BUILDING_VIEW_INCLUDE }>;

export function toBuildingView(b: BuildingWithView): BuildingView {
  return {
    id: b.id,
    code: b.definition.code as BuildingCode,
    status: b.status,
    tileId: b.tileId,
    x: b.tile.region.regionX * REGION_SIZE + b.tile.localX,
    y: b.tile.region.regionY * REGION_SIZE + b.tile.localY,
    level: b.level,
    efficiencyBasisPoints: b.efficiencyBasisPoints,
    constructionStartedAt: b.constructionStartedAt?.toISOString() ?? null,
    completesAt:
      b.status === 'UNDER_CONSTRUCTION' ? (b.jobs[0]?.dueAt.toISOString() ?? null) : null,
    activatedAt: b.activatedAt?.toISOString() ?? null,
  };
}

/** Buildings that still occupy their tile. */
export const STANDING: { notIn: ('CANCELLED' | 'DESTROYED')[] } = {
  notIn: ['CANCELLED', 'DESTROYED'],
};
