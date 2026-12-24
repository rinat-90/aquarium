import { useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { authClient } from '../../lib/auth-client';
import { loginPath, safeRedirect } from '../../lib/safe-redirect';
import { t } from '../../i18n';

export function VerifyEmailPage() {
  const [params] = useSearchParams();
  const email = params.get('email')?.trim() ?? '';
  const redirectTo = safeRedirect(params.get('redirect'));
  const [sending, setSending] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  async function resend() {
    if (!email || sending) return;
    setSending(true);
    setMessage('');
    setError('');
    try {
      const result = await authClient.sendVerificationEmail({
        email,
        callbackURL: `${window.location.origin}${redirectTo}`,
      });
      if (result.error) throw new Error(result.error.message ?? 'Unable to send email');
      setMessage(t('If the account exists and is unverified, a new email will arrive shortly.'));
    } catch {
      setError(t('Unable to send verification email. Please try again.'));
    } finally {
      setSending(false);
    }
  }

  return (
    <>
      <h1>{t('Check your email')}</h1>
      <p className="auth-lead">
        {t("We've sent a verification link to your inbox. Open it to finish signing up.")}
      </p>

      {email && <p className="auth-email">{email}</p>}
      <p className="auth-lead">
        {t("Didn't receive it? Check your spam folder, or request another link.")}
      </p>
      {message && (
        <div className="auth-success" role="status">
          {message}
        </div>
      )}
      {error && (
        <div className="auth-error" role="alert">
          {error}
        </div>
      )}
      <button
        className="ui-button ui-button--primary"
        type="button"
        disabled={!email || sending}
        onClick={() => void resend()}
      >
        {sending ? t('Sending…') : t('Resend verification email')}
      </button>
      <p className="auth-switch">
        <Link to={loginPath(redirectTo)}>{t('Back to sign in')}</Link>
      </p>
      <p className="auth-switch">
        <Link to={redirectTo}>{t("I've verified my email")}</Link>
      </p>
    </>
  );
}
