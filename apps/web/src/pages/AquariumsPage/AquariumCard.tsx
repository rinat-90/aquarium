import { Link } from 'react-router';
import type { ApiAquarium } from '../../lib/aquarium-api';
import { AquariumWindow } from '../../components/AquariumWindow/AquariumWindow';

type AquariumCardProps = {
  aquarium: ApiAquarium;
  isBroadcasting?: boolean;
  /** The first aquarium gets the full width. */
  featured?: boolean;
};

export function AquariumCard({
  aquarium,
  isBroadcasting = false,
  featured = false,
}: AquariumCardProps) {
  const count = aquarium.fish.length;

  return (
    <Link
      className={`aquarium-card${featured ? ' aquarium-card--featured' : ''}`}
      to={`/aquariums/${encodeURIComponent(aquarium.id)}`}
    >
      <AquariumWindow
        aquarium={aquarium}
        sizes={featured ? '(max-width: 1300px) 100vw, 1240px' : '(max-width: 720px) 100vw, 400px'}
        eager={featured}
      />
      <span className="aquarium-card__label">
        <strong>{aquarium.name}</strong>
        <span>{count === 0 ? 'No fish yet' : `${count} fish`}</span>
        {isBroadcasting && <span className="aquarium-card__live">On TV now</span>}
      </span>
    </Link>
  );
}
