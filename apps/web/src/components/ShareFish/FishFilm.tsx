import { useEffect, useRef, useState } from 'react';

import type { CreatedFish } from '../../types/fish';
import { ThreeAquariumView } from '../Aquarium3D/ThreeAquariumView';
import { WELCOME_APPEARANCE } from '../WelcomeTank/welcomeFish';
import { drawBrandMark, drawText } from './brandMark';
import { t } from '../../i18n';

/** Upright, so it fills a phone, but not so tall that a chat cuts it off. */
const WIDTH = 720;
const HEIGHT = 900;
/** Large, because the whole video is about this fish. */
const FISH_SIZE = 1.6;
const FPS = 30;
const BITS_PER_SECOND = 5_000_000;
const CAPTION_FADE_MS = 500;
/** After the name has gone, the fish swims off. */
const ENDING_MS = 1600;
/** A device this slow would make a bad video. */
const LONGEST_MS = 30_000;

type Props = {
  fish: CreatedFish;
  type: string;
  onDone: (video: Blob) => void;
  onFail: (reason: unknown) => void;
};

/** Films the entrance of one fish, and shows it while it is being filmed. */
export function FishFilm({ fish, type, onDone, onFail }: Props) {
  const filmRef = useRef<HTMLCanvasElement>(null);
  const [actors, setActors] = useState<CreatedFish[]>([]);
  const filmFrameRef = useRef<((canvas: HTMLCanvasElement) => void) | null>(null);
  const captionRef = useRef({ shown: false, since: -Infinity, seen: false });
  const callbacksRef = useRef({ onDone, onFail });

  useEffect(() => {
    callbacksRef.current = { onDone, onFail };
  }, [onDone, onFail]);

  useEffect(() => {
    const film = filmRef.current!;
    const context = film.getContext('2d')!;
    const chunks: Blob[] = [];
    let recorder: MediaRecorder | null = null;
    let finished = false;
    captionRef.current = { shown: false, since: -Infinity, seen: false };

    const stopCamera = () => {
      filmFrameRef.current = null;
      window.clearTimeout(tooLong);
      document.removeEventListener('visibilitychange', handleHidden);
      recorder?.stream.getTracks().forEach((track) => track.stop());
    };
    const fail = (reason: unknown) => {
      if (finished) return;
      finished = true;
      stopCamera();
      callbacksRef.current.onFail(reason);
    };
    const finish = () => {
      if (finished || recorder?.state !== 'recording') return;
      recorder.stop();
    };
    // A hidden page stops drawing, and the video would freeze.
    const handleHidden = () => {
      if (document.hidden) fail(new Error('The page was hidden while filming'));
    };
    const tooLong = window.setTimeout(() => fail(new Error('Filming took too long')), LONGEST_MS);
    document.addEventListener('visibilitychange', handleHidden);

    const start = () => {
      recorder = new MediaRecorder(film.captureStream(FPS), {
        mimeType: type,
        videoBitsPerSecond: BITS_PER_SECOND,
      });
      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) chunks.push(event.data);
      };
      recorder.onerror = fail;
      recorder.onstop = () => {
        if (finished) return;
        finished = true;
        stopCamera();
        // Without the codecs, which some apps do not understand.
        callbacksRef.current.onDone(new Blob(chunks, { type: type.split(';')[0] }));
      };
      recorder.start();
    };

    filmFrameRef.current = (tank) => {
      const now = performance.now();
      const caption = captionRef.current;
      context.drawImage(tank, 0, 0, WIDTH, HEIGHT);

      const faded = Math.min(1, (now - caption.since) / CAPTION_FADE_MS);
      context.globalAlpha = caption.shown ? faded : caption.seen ? 1 - faded : 0;
      context.textAlign = 'center';
      drawText(context, {
        text: fish.name,
        x: WIDTH / 2,
        y: HEIGHT * 0.79,
        size: 64,
        weight: 700,
        maxWidth: WIDTH - 80,
      });
      context.globalAlpha = 1;
      drawBrandMark(context);

      try {
        if (!recorder) {
          start();
          // The fish enters an aquarium that is already on film.
          setActors([{ ...fish, id: `film-${crypto.randomUUID()}`, size: FISH_SIZE }]);
        } else if (caption.seen && !caption.shown && now - caption.since > ENDING_MS) {
          finish();
        }
      } catch (error) {
        fail(error);
      }
    };

    return () => {
      finished = true;
      if (recorder?.state === 'recording') recorder.stop();
      stopCamera();
    };
  }, [fish, type]);

  useEffect(() => {}, [actors]);

  return (
    <div className="share-fish__film">
      <canvas ref={filmRef} width={WIDTH} height={HEIGHT} aria-hidden="true" />
      <div
        className="share-fish__stage"
        style={{ width: WIDTH, height: HEIGHT }}
        aria-hidden="true"
      >
        <ThreeAquariumView
          createdFish={actors}
          aquariumId="film"
          appearance={WELCOME_APPEARANCE}
          embedded
          interactive={false}
          showDebugStats={false}
          onIntroduction={(introduced) => {
            const caption = captionRef.current;
            if (introduced) caption.seen = true;
            else if (!caption.seen) return;
            caption.shown = introduced !== null;
            caption.since = performance.now();
          }}
          recording={{ onFrame: (canvas) => filmFrameRef.current?.(canvas) }}
        />
      </div>
      <p role="status">{t('Filming, about 10 seconds…')}</p>
    </div>
  );
}
