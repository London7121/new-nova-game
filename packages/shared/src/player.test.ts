import { describe, expect, it } from 'vitest';

import {
  displayNameKey,
  displayNameProblem,
  displayNameSchema,
  normalizeDisplayName,
  updateProfileRequestSchema,
} from './player.js';

describe('display names', () => {
  it('normalizes whitespace and compatibility characters', () => {
    expect(normalizeDisplayName('  Kamol   Builder ')).toBe('Kamol Builder');
    expect(normalizeDisplayName('Ｎｏｖａｒｉｓ')).toBe('Novaris');
  });

  it('accepts names in any script', () => {
    for (const name of [
      'Kamol',
      'Ulug‘bek',
      "O'tkir",
      'Gʻayrat',
      'Тимур',
      'player_01',
      'J.R.Smith',
    ]) {
      expect(displayNameProblem(normalizeDisplayName(name))).toBeNull();
    }
  });

  it('counts code points, not UTF-16 units', () => {
    expect(displayNameProblem('ab')).toBe('TOO_SHORT');
    expect(displayNameProblem('𝔸𝔹ℂ')).toBeNull();
    expect(displayNameProblem('a'.repeat(32))).toBeNull();
    expect(displayNameProblem('a'.repeat(33))).toBe('TOO_LONG');
  });

  it('rejects symbols, edge separators, doubled separators and digits-only names', () => {
    for (const name of [
      '<script>',
      '_kamol',
      'kamol-',
      "'kamol",
      'ka--mol',
      'ka. mol',
      '12345',
      'hi😀x',
    ]) {
      expect(displayNameProblem(name)).toBe('INVALID_CHARACTERS');
    }
  });

  it('reserves names that could impersonate the game', () => {
    expect(displayNameProblem('NOVA')).toBe('RESERVED');
    expect(displayNameProblem('Admin')).toBe('RESERVED');
  });

  it('derives a case-insensitive key', () => {
    expect(displayNameKey(' KaMoL ')).toBe('kamol');
  });

  it('reports the problem code as the schema issue message', () => {
    const result = displayNameSchema.safeParse('x');
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.message).toBe('TOO_SHORT');
    expect(displayNameSchema.parse('  New   Dawn ')).toBe('New Dawn');
  });
});

describe('updateProfileRequestSchema', () => {
  it('requires at least one field', () => {
    expect(updateProfileRequestSchema.safeParse({}).success).toBe(false);
    expect(updateProfileRequestSchema.safeParse({ language: 'en' }).success).toBe(true);
  });

  it('rejects unknown fields', () => {
    expect(updateProfileRequestSchema.safeParse({ language: 'en', level: 7 }).success).toBe(false);
  });
});
