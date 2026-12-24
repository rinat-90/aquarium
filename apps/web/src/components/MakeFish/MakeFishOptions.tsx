import { Link } from 'react-router';
import './MakeFishOptions.css';
import { msg, t } from '../../i18n';

const OPTIONS = [
  {
    to: '/fish/create/draw',
    picture: '/scenes/make-draw.webp',
    title: msg('Draw on screen'),
    text: msg('Use your finger or mouse.'),
  },
  {
    to: '/fish/create/scan',
    picture: '/scenes/make-scan.webp',
    title: msg('Scan a paper drawing'),
    text: msg('Take a photo of a fish you drew.'),
  },
  {
    to: '/fish/create/3d',
    picture: '/scenes/make-paint.webp',
    title: msg('Paint a 3D fish'),
    text: msg('Pick a fish and color it in.'),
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
                <strong>{t(option.title)}</strong>
                <span>{t(option.text)}</span>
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
        {t('Want lines to color in?')}{' '}
        <Link to="/coloring-pages">{t('Print a free coloring page')}</Link>
      </p>
    </>
  );
}
