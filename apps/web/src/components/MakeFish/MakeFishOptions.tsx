import { Link } from 'react-router';
import './MakeFishOptions.css';

const OPTIONS = [
  {
    to: '/fish/create/draw',
    picture: '/scenes/make-draw.webp',
    title: 'Draw on screen',
    text: 'Use your finger or mouse.',
  },
  {
    to: '/fish/create/scan',
    picture: '/scenes/make-scan.webp',
    title: 'Scan a paper drawing',
    text: 'Take a photo of a fish you drew.',
  },
  {
    to: '/fish/create/3d',
    picture: '/scenes/make-paint.webp',
    title: 'Paint a 3D fish',
    text: 'Pick a fish and color it in.',
  },
];

/** The three ways to make a fish. Without an aquarium to put it in, they are only shown. */
export function MakeFishOptions({ aquariumId }: { aquariumId: string | null }) {
  return (
    <>
      <ul className="make-fish">
        {OPTIONS.map((option) => {
          const content = (
            <>
              <img src={option.picture} alt="" width={720} height={540} />
              <span className="make-fish__text">
                <strong>{option.title}</strong>
                <span>{option.text}</span>
              </span>
            </>
          );
          return (
            <li key={option.to}>
              {aquariumId ? (
                <Link
                  className="make-fish__option"
                  to={`${option.to}?aquariumId=${encodeURIComponent(aquariumId)}`}
                >
                  {content}
                </Link>
              ) : (
                <span className="make-fish__option is-disabled">{content}</span>
              )}
            </li>
          );
        })}
      </ul>
      <p className="make-fish__pages">
        Want lines to color in? <Link to="/coloring-pages">Print a free coloring page</Link>
      </p>
    </>
  );
}
