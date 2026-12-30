import { Icon } from '../ui/Icon';
import { Skeleton } from '../ui/Skeleton';
import './AquariumHUD.css';

type AquariumHUDProps = {
  /** The name and the fish are not known yet. */
  loading: boolean;
  /** Hides the actions, which would cover the sand in front. */
  decorating: boolean;
  name: string;
  fishCount: number;
  /** How many fish grow when they are fed now. */
  readyToGrow: number;
  feedCooldownSeconds: number;
  feedPending: boolean;
  onBack: () => void;
  onAddFish: () => void;
  onSettings: () => void;
  onDecorate: () => void;
  onViewFish: () => void;
  onFeed: () => void;
  evening: boolean;
  onEvening: (on: boolean) => void;
  sound: boolean;
  onSound: (on: boolean) => void;
};

export function AquariumHUD({
  loading,
  decorating,
  name,
  fishCount,
  readyToGrow,
  feedCooldownSeconds,
  feedPending,
  onBack,
  onAddFish,
  onSettings,
  onDecorate,
  onViewFish,
  onFeed,
  evening,
  onEvening,
  sound,
  onSound,
}: AquariumHUDProps) {
  return (
    <div className="aquarium-hud">
      <header className="aquarium-hud__header">
        <button
          className="aquarium-hud__icon-button"
          type="button"
          onClick={onBack}
          aria-label="Back to aquariums"
        >
          <Icon name="back" />
        </button>

        <div className="aquarium-hud__title">
          {loading ? (
            <strong>
              <Skeleton shape="text" width="8em" />
            </strong>
          ) : (
            <>
              <strong>{name}</strong>
              <span>
                {/* One text, so that it also changes on a page translated by the browser. */}
                {`${fishCount} fish${readyToGrow > 0 ? `, ${readyToGrow} ready to grow` : ''}`}
              </span>
            </>
          )}
        </div>

        <button
          className="aquarium-hud__icon-button aquarium-hud__first-setting"
          type="button"
          onClick={() => onSound(!sound)}
          aria-label="Water sounds"
          aria-pressed={sound}
          title={sound ? 'Turn sound off' : 'Turn sound on'}
        >
          <Icon name={sound ? 'sound' : 'soundOff'} />
        </button>

        <button
          className="aquarium-hud__icon-button"
          type="button"
          onClick={() => onEvening(!evening)}
          aria-label="Evening mode"
          aria-pressed={evening}
          title="Evening mode"
        >
          <Icon name="moon" />
        </button>

        <button
          className="aquarium-hud__icon-button"
          type="button"
          onClick={onSettings}
          aria-label="Aquarium settings"
          title="Settings"
        >
          <Icon name="settings" />
        </button>
      </header>

      {!decorating && (
        <nav className="aquarium-hud__actions" aria-label="Aquarium actions">
          <button type="button" onClick={onAddFish}>
            <Icon name="fish" size={24} />
            Add fish
          </button>

          <button type="button" onClick={onFeed} disabled={feedPending || feedCooldownSeconds > 0}>
            <Icon name="food" size={24} />
            <span>
              {feedPending
                ? 'Feeding…'
                : feedCooldownSeconds > 0
                  ? `Feed in ${feedCooldownSeconds}s`
                  : 'Feed'}
            </span>
          </button>

          <button type="button" onClick={onViewFish}>
            <Icon name="list" size={24} />
            My fish
          </button>

          <button type="button" onClick={onDecorate}>
            <Icon name="decorate" size={24} />
            Decorate
          </button>
        </nav>
      )}
    </div>
  );
}
