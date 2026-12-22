import { useId, useState, type FormEvent } from 'react';

import {
  DISPLAY_NAME_MAX_LENGTH,
  displayNameProblem,
  normalizeDisplayName,
  type MeResponse,
} from '@afterworld/shared';

import { describeError } from '../lib/errors.js';
import type { Dictionary } from '../lib/i18n.js';

interface NameFormProps {
  t: Dictionary;
  initialValue: string;
  submitLabel: string;
  onSubmit: (displayName: string) => Promise<MeResponse>;
  onSaved: (me: MeResponse) => void;
  onCancel?: () => void;
}

/** Display-name input with the same rules as the server, checked as the player types. */
export function NameForm({
  t,
  initialValue,
  submitLabel,
  onSubmit,
  onSaved,
  onCancel,
}: NameFormProps) {
  const inputId = useId();
  const hintId = useId();
  const [value, setValue] = useState(initialValue);
  const [touched, setTouched] = useState(initialValue.length > 0);
  const [busy, setBusy] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  const normalized = normalizeDisplayName(value);
  const problem = displayNameProblem(normalized);
  const message = serverError ?? (touched && problem ? t.nameProblems[problem] : null);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setTouched(true);
    if (problem || busy) return;
    setBusy(true);
    setServerError(null);
    try {
      onSaved(await onSubmit(normalized));
    } catch (error) {
      setServerError(describeError(error, t));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="name-form" onSubmit={(e) => void submit(e)} noValidate>
      <label className="field-label" htmlFor={inputId}>
        {t.onboarding.nameLabel}
      </label>
      <input
        id={inputId}
        className="input"
        value={value}
        maxLength={DISPLAY_NAME_MAX_LENGTH * 2}
        autoComplete="nickname"
        autoCapitalize="words"
        spellCheck={false}
        enterKeyHint="done"
        aria-invalid={message ? true : undefined}
        aria-describedby={hintId}
        onChange={(e) => {
          setValue(e.target.value);
          setTouched(true);
          setServerError(null);
        }}
      />
      <p
        id={hintId}
        className={message ? 'field-error' : 'field-hint'}
        role={message ? 'alert' : undefined}
      >
        {message ?? t.onboarding.nameHint}
      </p>
      <div className="actions">
        {onCancel && (
          <button type="button" className="button button--ghost" onClick={onCancel} disabled={busy}>
            {t.profile.cancel}
          </button>
        )}
        <button type="submit" className="button" disabled={busy || (touched && problem !== null)}>
          {busy ? t.loading : submitLabel}
        </button>
      </div>
    </form>
  );
}
