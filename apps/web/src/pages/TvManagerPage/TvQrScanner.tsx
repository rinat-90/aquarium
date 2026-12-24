import { Icon } from '../../components/ui/Icon';
import { errorText, t } from '../../i18n';
import { useEffect, useRef, useState } from 'react';
import { BrowserQRCodeReader } from '@zxing/browser';

type Props = {
  onClose: () => void;
  onScanned: (url: string) => void;
};

export function TvQrScanner({ onClose, onScanned }: Props) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const onScannedRef = useRef(onScanned);
  const scanCompletedRef = useRef(false);

  const [error, setError] = useState('');
  const [scanned, setScanned] = useState(false);
  const [cameraReady, setCameraReady] = useState(false);

  useEffect(() => {
    onScannedRef.current = onScanned;
  }, [onScanned]);

  useEffect(() => {
    let cancelled = false;
    let controls: { stop: () => void } | undefined;

    const reader = new BrowserQRCodeReader();

    async function start() {
      if (!window.isSecureContext) {
        setError(t('Camera requires HTTPS.'));
        return;
      }

      if (!navigator.mediaDevices?.getUserMedia) {
        setError(t('Camera access is unavailable in this browser.'));
        return;
      }

      if (!videoRef.current) return;

      try {
        setError('');

        const devices = await BrowserQRCodeReader.listVideoInputDevices();

        if (cancelled) return;

        const rearCamera = devices.find((device) => /back|rear|environment/i.test(device.label));

        controls = await reader.decodeFromVideoDevice(
          rearCamera?.deviceId,
          videoRef.current,
          (result) => {
            if (!result || cancelled || scanCompletedRef.current) {
              return;
            }

            try {
              const url = new URL(result.getText());

              const isValidPairingUrl =
                url.origin === window.location.origin &&
                /^\/tv\/pair\/[^/]+\/?$/.test(url.pathname);

              if (!isValidPairingUrl) {
                setError(t("This isn't a Drawarium TV code. Scan the code on your TV."));
                return;
              }

              scanCompletedRef.current = true;
              cancelled = true;

              setScanned(true);
              setError('');

              controls?.stop();

              onScannedRef.current(url.pathname + url.search);
            } catch {
              setError(t('Invalid QR code. Try again.'));
            }
          },
        );

        if (cancelled) {
          controls.stop();
          return;
        }

        const video = videoRef.current;

        if (video) {
          video.muted = true;
          video.playsInline = true;

          try {
            await video.play();

            if (!cancelled) {
              setCameraReady(true);
            }
          } catch (playbackError) {
            if (!cancelled) {
              console.warn('[TV Scanner] Video playback failed:', playbackError);

              setError(t('Camera started, but video playback failed.'));
            }
          }
        }
      } catch (cameraError) {
        if (cancelled) return;

        console.error('[TV Scanner] Camera error:', cameraError);

        setError(errorText(cameraError, t('Unable to start camera.')));
      }
    }

    void start();

    return () => {
      cancelled = true;
      controls?.stop();
    };
  }, []);

  return (
    <div
      className="tv-qr-overlay"
      role="dialog"
      aria-modal="true"
      aria-label={t('Scan TV QR Code')}
    >
      <div className="tv-qr-panel">
        <div className="tv-qr-heading">
          <h2>{t('Scan the TV code')}</h2>

          <button
            type="button"
            className="ui-icon-button"
            onClick={onClose}
            aria-label={t('Close scanner')}
          >
            <Icon name="close" />
          </button>
        </div>

        <div className="tv-qr-camera">
          <video ref={videoRef} autoPlay muted playsInline />

          <div className={`tv-qr-frame ${scanned ? 'tv-qr-frame--success' : ''}`} />
        </div>

        <p className="tv-qr-status" aria-live="polite">
          {scanned
            ? t('Code found. Connecting…')
            : error
              ? t('Scanner needs attention')
              : cameraReady
                ? t('Point your camera at the code on your TV.')
                : t('Starting the camera…')}
        </p>

        {error && (
          <p role="alert" className="ui-error">
            {error}
          </p>
        )}
      </div>
    </div>
  );
}
