import type { DisplayNameProblem, SupportedLanguage } from '@afterworld/shared';

export const TABS = ['world', 'explore', 'create', 'society', 'profile'] as const;
export type Tab = (typeof TABS)[number];

interface Dictionary {
  tabs: Record<Tab, string>;
  connection: Record<'checking' | 'online' | 'degraded' | 'offline', string>;
  comingSoon: string;
  outsideTelegram: string;
  loading: string;
  retry: string;
  errors: {
    network: string;
    loginExpired: string;
    loginFailed: string;
    accountBlocked: string;
    nameTaken: string;
    generic: string;
  };
  nameProblems: Record<DisplayNameProblem, string>;
  onboarding: {
    introTitle: string;
    introBody: string[];
    introNext: string;
    nameTitle: string;
    nameBody: string;
    nameLabel: string;
    nameHint: string;
    nameSubmit: string;
  };
  profile: {
    level: string;
    titles: Record<number, string>;
    creationXp: string;
    reputation: string;
    legacyScore: string;
    language: string;
    rename: string;
    save: string;
    cancel: string;
  };
}

const uz: Dictionary = {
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
  outsideTelegram: 'NOVA’ni Telegram ichida, bot orqali oching.',
  loading: 'Yuklanmoqda…',
  retry: 'Qayta urinish',
  errors: {
    network: 'Server bilan aloqa yo‘q. Internetni tekshirib, qayta urining.',
    loginExpired: 'Kirish muddati tugadi. Mini App’ni yopib, bot orqali qayta oching.',
    loginFailed: 'Kirib bo‘lmadi. Mini App’ni yopib, bot orqali qayta oching.',
    accountBlocked: 'Hisobingiz faol emas.',
    nameTaken: 'Bu nom band. Boshqasini tanlang.',
    generic: 'Nimadir xato ketdi. Qayta urining.',
  },
  nameProblems: {
    TOO_SHORT: 'Kamida 3 ta belgi.',
    TOO_LONG: 'Ko‘pi bilan 32 ta belgi.',
    INVALID_CHARACTERS:
      'Harf va raqamlar; ular orasida bitta probel, nuqta, chiziqcha, pastki chiziq yoki apostrof.',
    RESERVED: 'Bu nomni olib bo‘lmaydi.',
  },
  onboarding: {
    introTitle: 'NOVA’ga xush kelibsiz, Uyg‘ongan',
    introBody: [
      'NOVA — barcha o‘yinchilar uchun bitta umumiy, doimiy dunyo. Unda noma’lum tsivilizatsiya izlari, boy konlar, anomaliyalar va xarobalar yashiringan.',
      'Kashf eting, resurs to‘plang, quring va boshqalar bilan hamkorlik qiling. Siz oflayn bo‘lganingizda ham dunyo yashashda davom etadi.',
      'Muhim ishlaringiz Dunyo Xotirasiga abadiy yoziladi.',
    ],
    introNext: 'Davom etish',
    nameTitle: 'Ismingizni tanlang',
    nameBody:
      'Bu nom boshqa o‘yinchilarga va dunyo tarixida ko‘rinadi. Keyin Profil’da o‘zgartirishingiz mumkin.',
    nameLabel: 'O‘yindagi ism',
    nameHint: '3–32 belgi, noyob bo‘lishi kerak.',
    nameSubmit: 'NOVA’ga kirish',
  },
  profile: {
    level: 'Daraja',
    titles: {
      1: 'Uyg‘ongan',
      2: 'Quruvchi',
      3: 'Me’mor',
      4: 'Asoschi',
      5: 'Yaratuvchi',
      6: 'Kashshof',
      7: 'Afsona',
    },
    creationXp: 'Yaratish tajribasi',
    reputation: 'Obro‘',
    legacyScore: 'Meros',
    language: 'Til',
    rename: 'Ismni o‘zgartirish',
    save: 'Saqlash',
    cancel: 'Bekor qilish',
  },
};

const en: Dictionary = {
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
  outsideTelegram: 'Open NOVA inside Telegram, from the bot.',
  loading: 'Loading…',
  retry: 'Try again',
  errors: {
    network: 'Cannot reach the server. Check your connection and try again.',
    loginExpired: 'Your login has expired. Close the Mini App and reopen it from the bot.',
    loginFailed: 'Could not log in. Close the Mini App and reopen it from the bot.',
    accountBlocked: 'Your account is not active.',
    nameTaken: 'That name is taken. Choose another.',
    generic: 'Something went wrong. Try again.',
  },
  nameProblems: {
    TOO_SHORT: 'At least 3 characters.',
    TOO_LONG: 'At most 32 characters.',
    INVALID_CHARACTERS:
      'Letters and digits, joined by single spaces, dots, dashes, underscores or apostrophes.',
    RESERVED: 'This name is not available.',
  },
  onboarding: {
    introTitle: 'Welcome to NOVA, Awakened',
    introBody: [
      'NOVA is one shared, persistent world for every player. It hides the remnants of an unknown civilization: rich deposits, anomalies and ruins.',
      'Explore, gather, build and cooperate with others. The world keeps living while you are offline.',
      'Your significant deeds are written into World Memory for good.',
    ],
    introNext: 'Continue',
    nameTitle: 'Choose your name',
    nameBody:
      'Other players and the world’s history will see this name. You can change it later in Profile.',
    nameLabel: 'In-game name',
    nameHint: '3–32 characters, must be unique.',
    nameSubmit: 'Enter NOVA',
  },
  profile: {
    level: 'Level',
    titles: {
      1: 'Awakened',
      2: 'Builder',
      3: 'Architect',
      4: 'Founder',
      5: 'Creator',
      6: 'Pioneer',
      7: 'Legend',
    },
    creationXp: 'Creation XP',
    reputation: 'Reputation',
    legacyScore: 'Legacy',
    language: 'Language',
    rename: 'Change name',
    save: 'Save',
    cancel: 'Cancel',
  },
};

const dictionaries: Record<SupportedLanguage, Dictionary> = { uz, en };

export type { Dictionary };

/** Uzbek is the default launch language; English for English-language clients. */
export function pickLanguage(languageCode: string | undefined): SupportedLanguage {
  return languageCode?.toLowerCase().startsWith('en') ? 'en' : 'uz';
}

export function dictionaryFor(language: SupportedLanguage): Dictionary {
  return dictionaries[language];
}
