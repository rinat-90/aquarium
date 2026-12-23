import { Icon } from '../ui/Icon';
import './AquariumHUD.css';

type AquariumHUDProps = {
  name: string;
  fishCount: number;
  feedCooldownSeconds: number;
  feedPending: boolean;
  onBack: () => void;
  onAddFish: () => void;
  onSettings: () => void;
  onDecorate: () => void;
  onViewFish: () => void;
  onFeed: () => void;
};

export function AquariumHUD({
  name,
  fishCount,
  feedCooldownSeconds,
  feedPending,
  onBack,
  onAddFish,
  onSettings,
  onDecorate,
  onViewFish,
  onFeed,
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
          <strong>{name}</strong>
          <span>{fishCount} fish</span>
        </div>

        <button
          className="aquarium-hud__icon-button aquarium-hud__settings"
          type="button"
          onClick={onSettings}
          aria-label="Aquarium settings"
          title="Settings"
        >
          <Icon name="settings" />
        </button>
      </header>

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
    </div>
  );
}
