import { Icon } from '../../components/ui/Icon';
import { useEffect, useRef, useState } from 'react';
import { BrowserQRCodeReader } from '@zxing/browser';
import { cameraProblem } from '../../lib/camera-problem';

const OTHER_WAY = "scan the code with your phone's own camera app";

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
        setError(cameraProblem(null, OTHER_WAY));
        return;
      }

      if (!navigator.mediaDevices?.getUserMedia) {
        setError(cameraProblem(null, OTHER_WAY));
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
                setError("This isn't a Drawarium TV code. Scan the code on your TV.");
                return;
              }

              scanCompletedRef.current = true;
              cancelled = true;

              setScanned(true);
              setError('');

              controls?.stop();

              onScannedRef.current(url.pathname + url.search);
            } catch {
              setError('Invalid QR code. Try again.');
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

              setError('Camera started, but video playback failed.');
            }
          }
        }
      } catch (cameraError) {
        if (cancelled) return;

        console.error('[TV Scanner] Camera error:', cameraError);

        setError(cameraProblem(cameraError, OTHER_WAY));
      }
    }

    void start();

    return () => {
      cancelled = true;
      controls?.stop();
    };
  }, []);

  return (
    <div className="tv-qr-overlay" role="dialog" aria-modal="true" aria-label="Scan TV QR Code">
      <div className="tv-qr-panel">
        <div className="tv-qr-heading">
          <h2>Scan the TV code</h2>

          <button
            type="button"
            className="ui-icon-button"
            onClick={onClose}
            aria-label="Close scanner"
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
            ? 'Code found. Connecting…'
            : error
              ? 'Scanner needs attention'
              : cameraReady
                ? 'Point your camera at the code on your TV.'
                : 'Starting the camera…'}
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
