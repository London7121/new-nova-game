import { z } from 'zod';

/** Resource codes seeded in the `resources` table (GDD §9). */
export const RESOURCE_CODES = ['MATTER', 'ENERGY', 'CRYSTAL', 'DATA', 'RELIC'] as const;
export type ResourceCode = (typeof RESOURCE_CODES)[number];
export const resourceCodeSchema = z.enum(RESOURCE_CODES);

/** Building definitions available in economy rules v1 (product decision P8). */
export const BUILDING_CODES = [
  'WAYFINDER_BEACON',
  'FLUX_GENERATOR',
  'DEPOT',
  'MATTER_EXTRACTOR',
] as const;
export const buildingCodeSchema = z.enum(BUILDING_CODES);
export type BuildingCode = z.infer<typeof buildingCodeSchema>;

export const BUILDING_CATEGORIES = [
  'ENERGY',
  'INDUSTRY',
  'SETTLEMENT',
  'RESEARCH',
  'INFRASTRUCTURE',
  'DEFENSE',
  'UTILITY',
  'LANDMARK',
] as const;
export type BuildingCategory = (typeof BUILDING_CATEGORIES)[number];

export const BUILDING_STATUSES = [
  'PLANNED',
  'UNDER_CONSTRUCTION',
  'ACTIVE',
  'DAMAGED',
  'DISABLED',
  'DESTROYED',
  'CANCELLED',
] as const;
export type BuildingStatus = (typeof BUILDING_STATUSES)[number];

/** Amounts per resource; missing resources mean zero. */
export const resourceAmountsSchema = z.partialRecord(resourceCodeSchema, z.number().int());
export type ResourceAmounts = z.infer<typeof resourceAmountsSchema>;

// ---- Responses --------------------------------------------------------------

export const inventoryResponseSchema = z.object({
  /** Every resource, in RESOURCE_CODES order, zero included. */
  resources: z.array(z.object({ code: resourceCodeSchema, quantity: z.number().int().min(0) })),
  storageCap: z.number().int().positive(),
  settledAt: z.iso.datetime(),
});
export type InventoryResponse = z.infer<typeof inventoryResponseSchema>;

export const buildingDefinitionViewSchema = z.object({
  code: buildingCodeSchema,
  category: z.enum(BUILDING_CATEGORIES),
  tier: z.number().int(),
  cost: resourceAmountsSchema,
  constructionSeconds: z.number().int().positive(),
  producesPerHour: resourceAmountsSchema,
  consumesPerHour: resourceAmountsSchema,
  storageBonus: z.number().int().min(0),
  requires: z.array(buildingCodeSchema),
  maxPerPlayer: z.number().int().positive().nullable(),
  xp: z.number().int().min(0),
});
export type BuildingDefinitionView = z.infer<typeof buildingDefinitionViewSchema>;

export const buildingCatalogResponseSchema = z.object({
  rulesVersion: z.number().int(),
  buildings: z.array(buildingDefinitionViewSchema),
});
export type BuildingCatalogResponse = z.infer<typeof buildingCatalogResponseSchema>;

export const buildingViewSchema = z.object({
  id: z.uuid(),
  code: buildingCodeSchema,
  status: z.enum(BUILDING_STATUSES),
  tileId: z.uuid(),
  /** Global tile coordinates. */
  x: z.number().int(),
  y: z.number().int(),
  level: z.number().int(),
  efficiencyBasisPoints: z.number().int(),
  constructionStartedAt: z.iso.datetime().nullable(),
  /** When construction finishes; null once active. */
  completesAt: z.iso.datetime().nullable(),
  activatedAt: z.iso.datetime().nullable(),
});
export type BuildingView = z.infer<typeof buildingViewSchema>;

export const claimTileSchema = z.object({
  id: z.uuid(),
  x: z.number().int(),
  y: z.number().int(),
  terrain: z.string().length(1),
});
export type ClaimTile = z.infer<typeof claimTileSchema>;

export const depositViewSchema = z.object({
  id: z.uuid(),
  tileId: z.uuid(),
  x: z.number().int(),
  y: z.number().int(),
  resource: resourceCodeSchema,
  reserve: z.number().int().min(0),
  reserveMax: z.number().int().positive(),
});
export type DepositView = z.infer<typeof depositViewSchema>;

export const gatherJobViewSchema = z.object({
  id: z.uuid(),
  siteId: z.uuid(),
  startedAt: z.iso.datetime(),
  dueAt: z.iso.datetime(),
  amount: z.number().int().positive(),
});
export type GatherJobView = z.infer<typeof gatherJobViewSchema>;

export const ONBOARDING_STEPS = ['GATHER_MATTER', 'BUILD_BEACON', 'DONE'] as const;
export type OnboardingStep = (typeof ONBOARDING_STEPS)[number];

export const homeResponseSchema = z.object({
  claim: z.object({
    regionX: z.number().int(),
    regionY: z.number().int(),
    /** Global tile coordinates of the claim's top-left tile. */
    originX: z.number().int(),
    originY: z.number().int(),
    size: z.number().int().positive(),
    tiles: z.array(claimTileSchema),
  }),
  deposit: depositViewSchema,
  buildings: z.array(buildingViewSchema),
  gatherJob: gatherJobViewSchema.nullable(),
  inventory: inventoryResponseSchema,
  onboardingStep: z.enum(ONBOARDING_STEPS),
  serverTime: z.iso.datetime(),
});
export type HomeResponse = z.infer<typeof homeResponseSchema>;

export const progressionResponseSchema = z.object({
  level: z.number().int().min(1),
  creationXp: z.number().int().min(0),
  /** XP at which the current level starts. */
  levelStartXp: z.number().int().min(0),
  /** XP needed for the next level; null at the top level. */
  nextLevelXp: z.number().int().positive().nullable(),
});
export type ProgressionResponse = z.infer<typeof progressionResponseSchema>;

// ---- Requests ---------------------------------------------------------------

export const createBuildingRequestSchema = z
  .object({ definitionCode: buildingCodeSchema, tileId: z.uuid() })
  .strict();
export type CreateBuildingRequest = z.infer<typeof createBuildingRequestSchema>;

export const buildingPreviewResponseSchema = z.object({
  allowed: z.boolean(),
  /** Error code of the first rule that fails, when not allowed. */
  reason: z.string().nullable(),
  cost: resourceAmountsSchema,
  missing: resourceAmountsSchema,
  constructionSeconds: z.number().int().positive(),
});
export type BuildingPreviewResponse = z.infer<typeof buildingPreviewResponseSchema>;

export const buildingIdParamsSchema = z.object({ buildingId: z.uuid() });
export const siteIdParamsSchema = z.object({ siteId: z.uuid() });

export const cancelBuildingResponseSchema = z.object({
  building: buildingViewSchema,
  refund: resourceAmountsSchema,
});
export type CancelBuildingResponse = z.infer<typeof cancelBuildingResponseSchema>;

export const resourceCatalogResponseSchema = z.object({
  resources: z.array(z.object({ code: resourceCodeSchema, tradeable: z.boolean() })),
});
export type ResourceCatalogResponse = z.infer<typeof resourceCatalogResponseSchema>;
