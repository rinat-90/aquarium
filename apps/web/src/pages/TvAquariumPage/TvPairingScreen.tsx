import { useEffect, useRef, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { Loading, Skeleton } from '../../components/ui/Skeleton';
import { LanguageSwitch } from '../../components/LanguageSwitch/LanguageSwitch';
import '../../components/ui/ui.css';
import './TvPairingScreen.css';
import { reportError } from '../../lib/report-error';
import { TvApiError, tvPairingApi } from '../../lib/tv-pairing-api';
import { errorText, t } from '../../i18n';

// A TV has no keyboard at hand, so it renews an expired code by itself. The
// limit stops a TV left on overnight from creating codes forever.
const MAX_RENEWALS = 24;

export type TvDisplayCredentials = {
  token: string;
  aquariumId: string;
  expiresAt: string;
};

type PairingChallenge = {
  code: string;
  expiresAt: string;
};

export function TvPairingScreen({
  onPaired,
}: {
  onPaired: (credentials: TvDisplayCredentials) => void;
}) {
  const [challenge, setChallenge] = useState<PairingChallenge | null>(null);

  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const renewalsRef = useRef(0);

  const onPairedRef = useRef(onPaired);

  useEffect(() => {
    onPairedRef.current = onPaired;
  }, [onPaired]);

  useEffect(() => {
    let cancelled = false;
    let completed = false;
    let timer: ReturnType<typeof setTimeout> | undefined;

    function renew() {
      if (renewalsRef.current >= MAX_RENEWALS) {
        setError(t('This code has expired.'));
        return;
      }

      renewalsRef.current += 1;
      setAttempt((value) => value + 1);
    }

    async function start() {
      try {
        const next = await tvPairingApi.create();

        if (cancelled) {
          return;
        }

        setChallenge(next);
        setError(null);

        async function poll() {
          if (cancelled || completed) return;

          // The server decides when a code expires, because TV clocks are often wrong.
          try {
            const result = await tvPairingApi.poll(next.code);

            if (cancelled || completed) return;

            if (result.status === 'paired') {
              completed = true;

              if (timer) clearTimeout(timer);

              onPairedRef.current({
                token: result.token,
                aquariumId: result.aquariumId,
                expiresAt: result.expiresAt,
              });

              return;
            }

            if (result.status === 'expired') {
              renew();
              return;
            }
          } catch (err) {
            if (cancelled) return;

            // The server no longer knows this code.
            if (err instanceof TvApiError && [404, 409, 410].includes(err.status)) {
              renew();
              return;
            }

            // A short network or server problem must not end the pairing.
            console.warn('[TV] Pairing poll failed, trying again:', err);
          }

          if (!cancelled && !completed) {
            timer = setTimeout(poll, 2000);
          }
        }

        timer = setTimeout(poll, 2000);
      } catch (err) {
        if (cancelled) return;

        console.error('[TV] Failed to create pairing:', err);
        reportError(err);

        setError(errorText(err, t('Could not create pairing code')));
      }
    }

    void start();

    return () => {
      cancelled = true;

      if (timer) {
        clearTimeout(timer);
      }
    };
  }, [attempt]);

  const url = challenge
    ? `${window.location.origin}/tv/pair/${encodeURIComponent(challenge.code)}`
    : '';

  return (
    <main className="tv-pairing">
      <section>
        <h1>{t('Watch your aquarium here')}</h1>

        <p>{t('Scan this code with your phone, then tap an aquarium.')}</p>

        {challenge && !error ? (
          <div className="tv-pairing__code">
            <QRCodeSVG value={url} size={300} />
          </div>
        ) : (
          !error && (
            <Loading label={t('Preparing the code…')}>
              <div className="tv-pairing__code">
                <Skeleton shape="paper" width={300} height={300} />
              </div>
            </Loading>
          )
        )}

        {error && (
          <>
            <p role="alert">{error}</p>

            <button
              type="button"
              className="ui-button ui-button--primary"
              onClick={() => {
                renewalsRef.current = 0;
                setChallenge(null);
                setError(null);
                setAttempt((value) => value + 1);
              }}
            >
              {t('Show a new code')}
            </button>
          </>
        )}
        <LanguageSwitch className="tv-pairing__language" />
      </section>
    </main>
  );
}
