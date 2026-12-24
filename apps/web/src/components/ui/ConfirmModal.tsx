import { useState, type FormEvent } from 'react';
import { Button } from './Button';
import { Modal } from './Modal';
import { errorText, t } from '../../i18n';

type ConfirmModalProps = {
  title: string;
  /** What will be lost, in one or two sentences. */
  message: string;
  /** Names the action, the same way as the button that opened this. */
  confirmLabel: string;
  /** When set, the person types this text before the action unlocks. */
  requiredText?: string;
  /** When set, the person types their password. It is passed to `onConfirm`. */
  askPassword?: boolean;
  onConfirm: (typed: string) => Promise<void>;
  onClose: () => void;
};

/** Asks before something that cannot be undone. Render it only while it is open. */
export function ConfirmModal({
  title,
  message,
  confirmLabel,
  requiredText,
  askPassword = false,
  onConfirm,
  onClose,
}: ConfirmModalProps) {
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const unlocked = askPassword
    ? typed !== ''
    : requiredText === undefined || typed.trim() === requiredText.trim();

  async function confirm() {
    if (busy || !unlocked) return;

    setBusy(true);
    setError(null);

    try {
      await onConfirm(typed);
      onClose();
    } catch (err) {
      setError(errorText(err, t('Something went wrong. Please try again.')));
      setBusy(false);
    }
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    void confirm();
  }

  return (
    <Modal
      open
      size="small"
      title={title}
      description={message}
      onClose={() => {
        if (!busy) onClose();
      }}
      footer={
        <>
          <Button variant="secondary" disabled={busy} onClick={onClose}>
            {t('Cancel')}
          </Button>
          <Button variant="danger" disabled={busy || !unlocked} onClick={() => void confirm()}>
            {busy ? t('Please wait…') : confirmLabel}
          </Button>
        </>
      }
    >
      {(askPassword || requiredText !== undefined) && (
        <form className="ui-confirm" onSubmit={handleSubmit}>
          <label className="ui-label" htmlFor="confirm-modal-text">
            {askPassword
              ? t('Your password')
              : t('Type “{word}” to confirm', { word: requiredText ?? '' })}
          </label>
          <input
            id="confirm-modal-text"
            className="ui-input"
            value={typed}
            type={askPassword ? 'password' : 'text'}
            autoComplete={askPassword ? 'current-password' : 'off'}
            autoCapitalize="none"
            disabled={busy}
            onChange={(event) => setTyped(event.target.value)}
          />
        </form>
      )}
      {error && (
        <p className="ui-error" role="alert">
          {error}
        </p>
      )}
    </Modal>
  );
}
