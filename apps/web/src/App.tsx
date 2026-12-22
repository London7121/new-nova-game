import { useEffect, useState } from 'react';

import { fetchConnectionState, type ConnectionState } from './lib/api.js';
import { dictionaryFor, pickLanguage, TABS, type Tab } from './lib/i18n.js';
import { getWebApp } from './lib/telegram.js';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:3000/api/v1';
const HEALTH_POLL_MS = 30_000;

export function App() {
  const webApp = getWebApp();
  const t = dictionaryFor(
    pickLanguage(webApp?.initDataUnsafe.user?.language_code ?? navigator.language),
  );
  const [tab, setTab] = useState<Tab>('world');
  const [connection, setConnection] = useState<ConnectionState>('checking');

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

  return (
    <div className="app">
      <header className="top-bar">
        <span className="brand">AFTERWORLD</span>
        <span className={`connection connection--${connection}`} role="status">
          {t.connection[connection]}
        </span>
      </header>

      <main className="screen">
        {!webApp && <p className="notice">{t.outsideTelegram}</p>}
        <h1>{t.tabs[tab]}</h1>
        <p className="muted">{t.comingSoon}</p>
      </main>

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
    </div>
  );
}
