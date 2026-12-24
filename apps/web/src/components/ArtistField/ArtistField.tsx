import { useId, useState } from 'react';

import { FISH_NAME_MAX_LENGTH } from '../../lib/fish-name';
import { recentArtists } from '../../lib/recent-artists';
import { t } from '../../i18n';
import './ArtistField.css';

type Props = {
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
};

/** Who made the fish. The TV says it when the fish arrives. */
export function ArtistField({ value, onChange, disabled }: Props) {
  const id = useId();
  const [recent] = useState(recentArtists);

  return (
    <div className="artist-field">
      <label htmlFor={id}>
        {t('Artist')} <span>{t('(optional)')}</span>
      </label>
      <input
        id={id}
        className="ui-input"
        value={value}
        maxLength={FISH_NAME_MAX_LENGTH}
        autoComplete="off"
        placeholder={t('Anya')}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value)}
      />
      {recent.length > 0 && (
        <div className="artist-field__recent" role="group" aria-label={t('Recent artists')}>
          {recent.map((name) => (
            <button
              key={name}
              type="button"
              aria-pressed={value === name}
              disabled={disabled}
              onClick={() => onChange(value === name ? '' : name)}
            >
              {name}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
