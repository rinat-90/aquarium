import { CHARACTER_INFO, fishCharacter } from '@aquarium/aquarium-engine/character';
import type { Meals } from '@aquarium/aquarium-engine/growth';

import { growthStory } from '../../lib/fish-life';
import { t } from '../../i18n';
import './FishLife.css';

/** How far a fish has grown and what it is like. */
export function FishLife({ fish }: { fish: Meals & { id: string } }) {
  const growth = growthStory(fish);
  const character = CHARACTER_INFO[fishCharacter(fish.id)];

  return (
    <dl className="fish-life">
      {growth && (
        <div>
          <dt>{growth.stage}</dt>
          <dd>
            {growth.progress !== null && (
              <span className="fish-life__bar" aria-hidden="true">
                <span style={{ width: `${Math.max(4, growth.progress * 100)}%` }} />
              </span>
            )}
            {growth.text}
          </dd>
        </div>
      )}
      <div>
        <dt>{t(character.name)}</dt>
        <dd>{t(character.about)}</dd>
      </div>
    </dl>
  );
}
