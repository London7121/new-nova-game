import { z } from 'zod';

import { SUPPORTED_LANGUAGES } from './constants.js';

/** Display names are counted in Unicode code points, matching PostgreSQL VARCHAR(32). */
export const DISPLAY_NAME_MIN_LENGTH = 3;
export const DISPLAY_NAME_MAX_LENGTH = 32;

/**
 * Letters (with combining marks) and digits of any script, joined by single
 * inner spaces, dots, dashes, underscores or apostrophes, so Uzbek names such as
 * O‘tkir or Ulug'bek work. Starts and ends with a letter or digit.
 */
const DISPLAY_NAME_PATTERN =
  /^[\p{L}\p{N}]\p{M}*(?:[\p{L}\p{N}]\p{M}*|[ ._'‘’ʼ-](?=[\p{L}\p{N}]))*$/u;

/** Names that could impersonate the game or its staff. Compared by display-name key. */
const RESERVED_DISPLAY_NAMES = new Set([
  'admin',
  'administrator',
  'afterworld',
  'moderator',
  'nova',
  'support',
  'system',
]);

/** Trims, applies NFKC and collapses runs of whitespace into one space. */
export function normalizeDisplayName(raw: string): string {
  return raw.normalize('NFKC').trim().replace(/\s+/gu, ' ');
}

/** The case-insensitive identity of a display name; unique across all players. */
export function displayNameKey(displayName: string): string {
  return normalizeDisplayName(displayName).toLowerCase();
}

export type DisplayNameProblem = 'TOO_SHORT' | 'TOO_LONG' | 'INVALID_CHARACTERS' | 'RESERVED';

/** Returns why a normalized display name is not allowed, or null when it is. */
export function displayNameProblem(normalized: string): DisplayNameProblem | null {
  const length = [...normalized].length;
  if (length < DISPLAY_NAME_MIN_LENGTH) return 'TOO_SHORT';
  if (length > DISPLAY_NAME_MAX_LENGTH) return 'TOO_LONG';
  if (!DISPLAY_NAME_PATTERN.test(normalized)) return 'INVALID_CHARACTERS';
  if (/^\p{N}+$/u.test(normalized)) return 'INVALID_CHARACTERS';
  if (RESERVED_DISPLAY_NAMES.has(normalized.toLowerCase())) return 'RESERVED';
  return null;
}

/** Normalizes, then validates. The issue message is the problem code. */
export const displayNameSchema = z
  .string()
  .max(256)
  .transform(normalizeDisplayName)
  .superRefine((value, ctx) => {
    const problem = displayNameProblem(value);
    if (problem) ctx.addIssue({ code: 'custom', message: problem });
  });

export const languageSchema = z.enum(SUPPORTED_LANGUAGES);

export const USER_STATUSES = ['ACTIVE', 'SUSPENDED', 'BANNED'] as const;
export const userStatusSchema = z.enum(USER_STATUSES);
export type UserStatus = z.infer<typeof userStatusSchema>;

export const userSummarySchema = z.object({
  id: z.uuid(),
  telegramUsername: z.string().nullable(),
  firstName: z.string(),
  lastName: z.string().nullable(),
  language: languageSchema,
  status: userStatusSchema,
});
export type UserSummary = z.infer<typeof userSummarySchema>;

export const playerProfileSchema = z.object({
  /** Null until the player chooses a name during onboarding. */
  displayName: z.string().nullable(),
  avatarKey: z.string().nullable(),
  level: z.number().int().min(1),
  creationXp: z.number().int().nonnegative(),
  reputation: z.number().int(),
  legacyScore: z.number().int().nonnegative(),
  onboardingCompletedAt: z.iso.datetime().nullable(),
});
export type PlayerProfile = z.infer<typeof playerProfileSchema>;

/** `GET /me`. */
export const meResponseSchema = z.object({
  user: userSummarySchema,
  profile: playerProfileSchema,
});
export type MeResponse = z.infer<typeof meResponseSchema>;

/** `PATCH /me/profile`. At least one field. */
export const updateProfileRequestSchema = z
  .object({
    displayName: displayNameSchema.optional(),
    language: languageSchema.optional(),
  })
  .strict()
  .refine((body) => body.displayName !== undefined || body.language !== undefined, {
    message: 'Provide displayName or language',
  });
export type UpdateProfileRequest = z.input<typeof updateProfileRequestSchema>;
