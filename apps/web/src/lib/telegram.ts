/**
 * Minimal typed bridge to Telegram.WebApp. Only what the client uses is typed.
 * initData is forwarded to the API verbatim; the server validates it (GDD §16).
 */
interface TelegramWebApp {
  initData: string;
  initDataUnsafe: { user?: { first_name?: string; language_code?: string } };
  colorScheme: 'light' | 'dark';
  platform: string;
  version: string;
  ready(): void;
  expand(): void;
  disableVerticalSwipes?(): void;
}

declare global {
  interface Window {
    Telegram?: { WebApp?: TelegramWebApp };
  }
}

export function getWebApp(): TelegramWebApp | undefined {
  const app = window.Telegram?.WebApp;
  // Outside Telegram the script still loads, but platform is "unknown" and initData is empty.
  return app && app.platform !== 'unknown' ? app : undefined;
}

export function initTelegram(): TelegramWebApp | undefined {
  const app = getWebApp();
  if (app) {
    app.ready();
    app.expand();
    app.disableVerticalSwipes?.();
  }
  return app;
}
