import { useState } from 'react';

import { SUPPORTED_LANGUAGES, type MeResponse, type SupportedLanguage } from '@afterworld/shared';

import { describeError } from '../lib/errors.js';
import type { Dictionary } from '../lib/i18n.js';
import { api } from '../lib/session.js';
import { NameForm } from './NameForm.js';

const LANGUAGE_LABELS: Record<SupportedLanguage, string> = { uz: 'O‘zbekcha', en: 'English' };

interface ProfileScreenProps {
  t: Dictionary;
  me: MeResponse;
  onChange: (me: MeResponse) => void;
}

export function ProfileScreen({ t, me, onChange }: ProfileScreenProps) {
  const [renaming, setRenaming] = useState(false);
  const [languageError, setLanguageError] = useState<string | null>(null);
  const { profile, user } = me;
  const title = t.profile.titles[profile.level] ?? t.profile.titles[7];

  const changeLanguage = async (language: SupportedLanguage) => {
    if (language === user.language) return;
    setLanguageError(null);
    try {
      onChange(await api.updateProfile({ language }));
    } catch (error) {
      setLanguageError(describeError(error, t));
    }
  };

  return (
    <main className="screen">
      <section className="card profile-head">
        <h1 className="profile-name">{profile.displayName}</h1>
        <p className="muted">
          {t.profile.level} {profile.level} · {title}
        </p>
        {renaming ? (
          <NameForm
            t={t}
            initialValue={profile.displayName ?? ''}
            submitLabel={t.profile.save}
            onSubmit={(displayName) => api.updateProfile({ displayName })}
            onSaved={(next) => {
              setRenaming(false);
              onChange(next);
            }}
            onCancel={() => setRenaming(false)}
          />
        ) : (
          <button type="button" className="button button--ghost" onClick={() => setRenaming(true)}>
            {t.profile.rename}
          </button>
        )}
      </section>

      <dl className="stats">
        <div className="card">
          <dt>{t.profile.creationXp}</dt>
          <dd>{profile.creationXp}</dd>
        </div>
        <div className="card">
          <dt>{t.profile.reputation}</dt>
          <dd>{profile.reputation}</dd>
        </div>
        <div className="card">
          <dt>{t.profile.legacyScore}</dt>
          <dd>{profile.legacyScore}</dd>
        </div>
      </dl>

      <section className="card">
        <h2 className="section-title">{t.profile.language}</h2>
        <div className="segmented" role="group" aria-label={t.profile.language}>
          {SUPPORTED_LANGUAGES.map((language) => (
            <button
              key={language}
              type="button"
              className={language === user.language ? 'segment segment--active' : 'segment'}
              aria-pressed={language === user.language}
              onClick={() => void changeLanguage(language)}
            >
              {LANGUAGE_LABELS[language]}
            </button>
          ))}
        </div>
        {languageError && (
          <p className="field-error" role="alert">
            {languageError}
          </p>
        )}
      </section>
    </main>
  );
}
