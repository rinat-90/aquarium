import { useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { authClient } from '../../lib/auth-client';
import { t } from '../../i18n';

export function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading) return;

    setLoading(true);
    setError('');

    try {
      const result = await authClient.requestPasswordReset({
        email: email.trim(),
        redirectTo: `${window.location.origin}/reset-password`,
      });

      if (result.error) {
        throw new Error(result.error.message ?? 'Unable to send reset email');
      }

      setSent(true);
    } catch {
      setError(t('Unable to send the reset email. Please try again.'));
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      <h1>{t('Forgot your password?')}</h1>
      <p className="auth-lead">
        {t("Enter your email address and we'll send you a link to reset your password.")}
      </p>

      {sent ? (
        <div className="auth-success" role="status">
          {t(
            "If an account exists for that email address, you'll receive a password reset link shortly. Please check your inbox.",
          )}
        </div>
      ) : (
        <form onSubmit={handleSubmit}>
          <div className="auth-field">
            <label htmlFor="reset-email">{t('Email address')}</label>
            <input
              className="ui-input"
              id="reset-email"
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              autoComplete="email"
              required
              disabled={loading}
            />
          </div>

          {error && (
            <div className="auth-error" role="alert">
              {error}
            </div>
          )}

          <button className="ui-button ui-button--primary" type="submit" disabled={loading}>
            {loading ? t('Sending…') : t('Send reset link')}
          </button>
        </form>
      )}

      <p className="auth-switch">
        <Link to="/login">{t('Back to sign in')}</Link>
      </p>
    </>
  );
}
