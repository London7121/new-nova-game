import { useState } from 'react';

import { displayNameProblem, normalizeDisplayName, type MeResponse } from '@afterworld/shared';

import type { Dictionary } from '../lib/i18n.js';
import { api } from '../lib/session.js';
import { NameForm } from './NameForm.js';

/** A Telegram first name, offered as the starting suggestion when it is a valid name. */
export function suggestedName(firstName: string): string {
  const candidate = normalizeDisplayName(firstName);
  return displayNameProblem(candidate) === null ? candidate : '';
}

interface OnboardingProps {
  t: Dictionary;
  me: MeResponse;
  onComplete: (me: MeResponse) => void;
}

/**
 * First session, GDD §4 steps 3-4: world introduction, then the player chooses
 * a unique name. Later steps (starter region, MATTER, Wayfinder Beacon) arrive
 * with the world and building sprints.
 */
export function Onboarding({ t, me, onComplete }: OnboardingProps) {
  const [step, setStep] = useState<'intro' | 'name'>('intro');

  if (step === 'intro') {
    return (
      <main className="screen onboarding">
        <p className="eyebrow">AFTERWORLD</p>
        <h1>{t.onboarding.introTitle}</h1>
        {t.onboarding.introBody.map((paragraph) => (
          <p key={paragraph} className="lead">
            {paragraph}
          </p>
        ))}
        <button type="button" className="button button--wide" onClick={() => setStep('name')}>
          {t.onboarding.introNext}
        </button>
      </main>
    );
  }

  return (
    <main className="screen onboarding">
      <h1>{t.onboarding.nameTitle}</h1>
      <p className="lead">{t.onboarding.nameBody}</p>
      <NameForm
        t={t}
        initialValue={suggestedName(me.user.firstName)}
        submitLabel={t.onboarding.nameSubmit}
        onSubmit={(displayName) => api.updateProfile({ displayName })}
        onSaved={onComplete}
      />
    </main>
  );
}
