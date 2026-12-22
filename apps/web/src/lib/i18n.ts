import type { SupportedLanguage } from '@afterworld/shared';

export const TABS = ['world', 'explore', 'create', 'society', 'profile'] as const;
export type Tab = (typeof TABS)[number];

const dictionary = {
  uz: {
    tabs: {
      world: 'Dunyo',
      explore: 'Kashfiyot',
      create: 'Yaratish',
      society: 'Jamiyat',
      profile: 'Profil',
    },
    connection: {
      checking: 'Ulanmoqda…',
      online: 'Onlayn',
      degraded: 'Cheklangan',
      offline: 'Oflayn',
    },
    comingSoon: 'Bu bo‘lim keyingi bosqichlarda ochiladi.',
    outsideTelegram: 'Telegram ichida oching: to‘liq imkoniyatlar faqat Mini App’da ishlaydi.',
  },
  en: {
    tabs: {
      world: 'World',
      explore: 'Explore',
      create: 'Create',
      society: 'Society',
      profile: 'Profile',
    },
    connection: {
      checking: 'Connecting…',
      online: 'Online',
      degraded: 'Degraded',
      offline: 'Offline',
    },
    comingSoon: 'This section opens in a later stage.',
    outsideTelegram: 'Open inside Telegram: full features only work in the Mini App.',
  },
} as const;

export type Dictionary = (typeof dictionary)[SupportedLanguage];

/** Uzbek is the default launch language; English for English-language clients. */
export function pickLanguage(languageCode: string | undefined): SupportedLanguage {
  return languageCode?.toLowerCase().startsWith('en') ? 'en' : 'uz';
}

export function dictionaryFor(language: SupportedLanguage): Dictionary {
  return dictionary[language];
}
