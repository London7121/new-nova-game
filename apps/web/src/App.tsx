import { useCallback, useEffect, useState } from 'react';

import type { MeResponse } from '@afterworld/shared';

import { Onboarding } from './components/Onboarding.js';
import { ProfileScreen } from './components/ProfileScreen.js';
import { WorldMap } from './components/WorldMap.js';
import { fetchConnectionState, type ConnectionState } from './lib/api.js';
import { NotInTelegramError } from './lib/client.js';
import { describeError } from './lib/errors.js';
import { dictionaryFor, pickLanguage, TABS, type Tab } from './lib/i18n.js';
import { API_BASE_URL, api } from './lib/session.js';
import { getWebApp } from './lib/telegram.js';

const HEALTH_POLL_MS = 30_000;

type Boot =
  | { kind: 'loading' }
  | { kind: 'outside' }
  | { kind: 'error'; error: unknown }
  | { kind: 'ready'; me: MeResponse };

export function App() {
  const webApp = getWebApp();
  const [boot, setBoot] = useState<Boot>({ kind: 'loading' });
  const [tab, setTab] = useState<Tab>('world');
  const [connection, setConnection] = useState<ConnectionState>('checking');

  // The player's saved language wins once known; until then, Telegram's.
  const t = dictionaryFor(
    boot.kind === 'ready'
      ? boot.me.user.language
      : pickLanguage(webApp?.initDataUnsafe.user?.language_code ?? navigator.language),
  );

  const start = useCallback(() => {
    setBoot({ kind: 'loading' });
    api.authenticate().then(
      (auth) => setBoot({ kind: 'ready', me: auth.me }),
      (error: unknown) =>
        setBoot(
          error instanceof NotInTelegramError ? { kind: 'outside' } : { kind: 'error', error },
        ),
    );
  }, []);

  useEffect(start, [start]);

  useEffect(() => {
    let cancelled = false;
    const check = async () => {
      const { state } = await fetchConnectionState(API_BASE_URL);
      if (!cancelled) setConnection(state);
    };
    void check();
    const timer = window.setInterval(() => void check(), HEALTH_POLL_MS);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, []);

  const setMe = (me: MeResponse) => setBoot({ kind: 'ready', me });

  let content: React.ReactNode;
  if (boot.kind === 'loading') {
    content = (
      <main className="screen screen--center">
        <p className="muted" role="status">
          {t.loading}
        </p>
      </main>
    );
  } else if (boot.kind === 'outside') {
    content = (
      <main className="screen screen--center">
        <p className="notice">{t.outsideTelegram}</p>
      </main>
    );
  } else if (boot.kind === 'error') {
    content = (
      <main className="screen screen--center">
        <p className="notice" role="alert">
          {describeError(boot.error, t)}
        </p>
        <button type="button" className="button" onClick={start}>
          {t.retry}
        </button>
      </main>
    );
  } else if (boot.me.profile.displayName === null) {
    content = <Onboarding t={t} me={boot.me} onComplete={setMe} />;
  } else if (tab === 'world') {
    content = <WorldMap t={t} />;
  } else if (tab === 'profile') {
    content = <ProfileScreen t={t} me={boot.me} onChange={setMe} />;
  } else {
    content = (
      <main className="screen">
        <h1>{t.tabs[tab]}</h1>
        <p className="muted">{t.comingSoon}</p>
      </main>
    );
  }

  const showNav = boot.kind === 'ready' && boot.me.profile.displayName !== null;

  return (
    <div className="app">
      <header className="top-bar">
        <span className="brand">AFTERWORLD</span>
        <span className={`connection connection--${connection}`} role="status">
          {t.connection[connection]}
        </span>
      </header>

      {content}

      {showNav && (
        <nav className="bottom-nav" aria-label="Main">
          {TABS.map((id) => (
            <button
              key={id}
              type="button"
              className={id === tab ? 'nav-item nav-item--active' : 'nav-item'}
              aria-current={id === tab ? 'page' : undefined}
              onClick={() => setTab(id)}
            >
              {t.tabs[id]}
            </button>
          ))}
        </nav>
      )}
    </div>
  );
}
