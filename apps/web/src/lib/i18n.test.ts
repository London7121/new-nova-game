import { describe, expect, it } from 'vitest';

import { dictionaryFor, pickLanguage, TABS } from './i18n.js';

describe('i18n', () => {
  it('defaults to Uzbek', () => {
    expect(pickLanguage(undefined)).toBe('uz');
    expect(pickLanguage('ru')).toBe('uz');
  });

  it('uses English for English clients', () => {
    expect(pickLanguage('en')).toBe('en');
    expect(pickLanguage('en-GB')).toBe('en');
  });

  it('has a label for every tab in every language', () => {
    for (const language of ['uz', 'en'] as const) {
      for (const tab of TABS) {
        expect(dictionaryFor(language).tabs[tab].length).toBeGreaterThan(0);
      }
    }
  });
});
