import { useEffect, useRef, useState } from 'react';

import filmLarge from '../../assets/film/film-large.mp4';
import filmSmall from '../../assets/film/film-small.mp4';
import still from '../../assets/film/still.jpg';
import { Icon } from '../../components/ui/Icon';

/** Some visitors asked their device for less movement or less data. */
function mayStartByItself(): boolean {
  const { connection } = navigator as Navigator & { connection?: { saveData?: boolean } };
  if (connection?.saveData) return false;
  return !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
}

/**
 * From paper to TV in 20 seconds, without sound. Nothing of the film is loaded
 * until the visitor scrolls to it. How it is made: apps/web/film.
 */
export function HomeFilm() {
  const boxRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const [started, setStarted] = useState(false);

  useEffect(() => {
    const box = boxRef.current;
    if (!box || typeof IntersectionObserver === 'undefined') return;
    let pausedByScroll = false;
    const observer = new IntersectionObserver(
      ([entry]) => {
        const video = videoRef.current;
        if (!video) {
          if (entry.isIntersecting && mayStartByItself()) setStarted(true);
        } else if (!entry.isIntersecting) {
          if (video.paused) return;
          pausedByScroll = true;
          video.pause();
        } else if (pausedByScroll) {
          pausedByScroll = false;
          void video.play().catch(() => {});
        }
      },
      { threshold: 0.5 },
    );
    observer.observe(box);
    return () => observer.disconnect();
  }, []);

  return (
    <div className="landing-film" ref={boxRef}>
      {started ? (
        <video
          ref={videoRef}
          poster={still}
          width={1920}
          height={1080}
          autoPlay
          muted
          playsInline
          controls
          aria-label="A crayon fish is drawn on paper, photographed with a phone, and swims in the aquarium on a TV"
        >
          <source src={filmSmall} type="video/mp4" media="(max-width: 760px)" />
          <source src={filmLarge} type="video/mp4" />
        </video>
      ) : (
        <button type="button" onClick={() => setStarted(true)} aria-label="Play the film">
          <img src={still} alt="" width={1280} height={720} loading="lazy" />
          <span className="landing-film__play">
            <Icon name="play" size={34} />
          </span>
        </button>
      )}
    </div>
  );
}
