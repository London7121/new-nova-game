import type { SupportedLanguage } from '@afterworld/shared';

/** Bot copy. Launch languages are Uzbek and English; Uzbek is the default (GDD §14). */
export const messages = {
  uz: {
    welcome:
      'NOVA sizni kutmoqda, Uyg‘ongan.\n\nO‘zingizdan keyin ham qoladigan narsa quring. Yaratganingizni himoya qiling.',
    openApp: 'NOVA’ni ochish',
    help: 'Buyruqlar:\n/start — NOVA’ni ochish\n/help — yordam',
  },
  en: {
    welcome:
      'NOVA awaits you, Awakened.\n\nBuild something that outlives you. Defend what you create.',
    openApp: 'Open NOVA',
    help: 'Commands:\n/start — open NOVA\n/help — help',
  },
} as const satisfies Record<SupportedLanguage, Record<string, string>>;

export type Messages = (typeof messages)[SupportedLanguage];

export function messagesFor(languageCode: string | undefined): Messages {
  return languageCode?.toLowerCase().startsWith('en') ? messages.en : messages.uz;
}
