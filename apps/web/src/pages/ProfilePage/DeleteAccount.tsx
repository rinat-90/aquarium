import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router';
import { GoogleButton } from '../../components/GoogleButton/GoogleButton';
import { Button } from '../../components/ui/Button';
import { ConfirmModal } from '../../components/ui/ConfirmModal';
import { Modal } from '../../components/ui/Modal';
import { accountApi, leaveDeletedAccount } from '../../lib/account-api';
import { googleProblem } from '../../lib/google-sign-in';
import { t } from '../../i18n';

const RETURN_PATH = '/profile?delete=1';

export function DeleteAccount({ email }: { email: string }) {
  const [params, setParams] = useSearchParams();
  const [step, setStep] = useState<'password' | 'word' | 'sign-in' | null>(null);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState(() => googleProblem(params.get('error')));

  const start = useCallback(async () => {
    setChecking(true);
    setError('');
    try {
      const { needsPassword, needsSignIn } = await accountApi.checkDeletion();
      setStep(needsSignIn ? 'sign-in' : needsPassword ? 'password' : 'word');
    } catch {
      setError(t('Could not reach the server. Please try again.'));
    } finally {
      setChecking(false);
    }
  }, []);

  // Back from Google: carry on, but still ask before deleting.
  const [resume] = useState(() => params.has('delete') && !params.has('error'));
  useEffect(() => {
    if (resume) void start();
    setParams({}, { replace: true });
    // Only when the page opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const close = () => setStep(null);

  return (
    <section className="profile-delete">
      <Button variant="danger" disabled={checking} onClick={() => void start()}>
        {t('Delete account')}
      </Button>
      {error && step === null && (
        <p className="ui-error" role="alert">
          {error}
        </p>
      )}

      {step === 'sign-in' && (
        <Modal
          open
          size="small"
          title={t('Is it you?')}
          description={t(
            'Before deleting the account {email}, sign in again. Nothing is deleted yet.',
            { email },
          )}
          onClose={close}
          footer={
            <GoogleButton
              returnTo={RETURN_PATH}
              errorPath={RETURN_PATH}
              email={email}
              onError={setError}
            />
          }
        >
          {error && (
            <p className="ui-error" role="alert">
              {error}
            </p>
          )}
        </Modal>
      )}

      {(step === 'password' || step === 'word') && (
        <ConfirmModal
          title={t('Delete your account?')}
          message={t(
            'Everything in {email} will be deleted for good: aquariums, the album and all drawings, including those from guests. TVs will disconnect and shared links will stop working.',
            { email },
          )}
          confirmLabel={t('Delete account')}
          {...(step === 'password' ? { askPassword: true } : { requiredText: t('delete') })}
          onConfirm={async (typed) => {
            await accountApi.delete(step === 'password' ? typed : undefined);
            leaveDeletedAccount();
          }}
          onClose={close}
        />
      )}
    </section>
  );
}
