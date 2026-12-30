import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router';
import { SignInAgain } from '../../components/SignInAgain/SignInAgain';
import { Button } from '../../components/ui/Button';
import { ConfirmModal } from '../../components/ui/ConfirmModal';
import { accountApi, leaveDeletedAccount } from '../../lib/account-api';
import { signInProblem, type OtherSignIn } from '../../lib/other-sign-ins';

const RETURN_PATH = '/profile?delete=1';

export function DeleteAccount({ email, hasPacks = false }: { email: string; hasPacks?: boolean }) {
  const [params, setParams] = useSearchParams();
  const [step, setStep] = useState<'password' | 'word' | 'sign-in' | null>(null);
  const [signIns, setSignIns] = useState<OtherSignIn[]>([]);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState(() => signInProblem(params.get('error')));

  const start = useCallback(async () => {
    setChecking(true);
    setError('');
    try {
      const { needsPassword, needsSignIn, signIns } = await accountApi.checkDeletion();
      setSignIns(signIns);
      setStep(needsSignIn ? 'sign-in' : needsPassword ? 'password' : 'word');
    } catch {
      setError('Could not reach the server. Please try again.');
    } finally {
      setChecking(false);
    }
  }, []);

  // Back from Google or Apple: carry on, but still ask before deleting.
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
        Delete account
      </Button>
      {error && step === null && (
        <p className="ui-error" role="alert">
          {error}
        </p>
      )}

      {step === 'sign-in' && (
        <SignInAgain
          names={signIns}
          description={`Before deleting the account ${email}, sign in again. Nothing is deleted yet.`}
          returnTo={RETURN_PATH}
          email={email}
          onClose={close}
        />
      )}

      {(step === 'password' || step === 'word') && (
        <ConfirmModal
          title="Delete your account?"
          message={`Everything in ${email} will be deleted for good: aquariums, the album and all drawings, including those from guests. TVs will disconnect and shared links will stop working.${hasPacks ? ' Your packs will be gone too.' : ''}`}
          confirmLabel="Delete account"
          {...(step === 'password' ? { askPassword: true } : { requiredText: 'delete' })}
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
