import './AquariumRemote.css';
import './AquariumRemoteOcean.css';

type RemoteFish = {
  id: string;
  name?: string | null;
  size: number;
};

type AquariumRemoteProps = {
  name: string;
  fish: RemoteFish[];
  onBack: () => void;
  onFeed: () => void;
  onAddFish: () => void;
  onViewFish: () => void;
  onWatch: () => void;
  onSettings: () => void;
  feedCooldownSeconds: number;
  feedPending: boolean;
  onEndBroadcast: () => void;
  endingBroadcast: boolean;
  isBroadcasting: boolean;
  onDecorate: () => void;
};

export function AquariumRemote({
  name,
  fish,
  onBack,
  onFeed,
  onAddFish,
  onViewFish,
  onWatch,
  onSettings,
  feedCooldownSeconds,
  feedPending,
  onEndBroadcast,
  endingBroadcast,
  isBroadcasting,
  onDecorate,
}: AquariumRemoteProps) {
  const empty = fish.length === 0;

  return (
    <div className="aquarium-remote">
      <header className="aquarium-remote__header">
        <button
          type="button"
          className="aquarium-remote__icon-button"
          onClick={onBack}
          aria-label="Back to aquariums"
        >
          ←
        </button>

        <div className="aquarium-remote__heading">
          <h1>{name}</h1>
          <span>🐠 Aquarium Remote</span>
        </div>

        <button
          type="button"
          className="aquarium-remote__icon-button"
          onClick={onSettings}
          aria-label="Aquarium settings"
        >
          ⚙
        </button>
      </header>

      <section className="aquarium-remote__hero">
        <button
          type="button"
          className="aquarium-remote__hero-toggle"
          onClick={empty ? onAddFish : onWatch}
        >
          <span className="aquarium-remote__hero-icon">🐠</span>

          <span className="aquarium-remote__hero-content">
            <strong>{empty ? 'Make your first fish' : 'Watch my aquarium'}</strong>
            <small>
              {empty ? 'Your aquarium is ready for it' : `${fish.length} fish swimming`}
            </small>
          </span>

          <span className="aquarium-remote__hero-chevron" aria-hidden="true">
            ›
          </span>
        </button>
      </section>

      <div className="aquarium-remote__actions">
        <button
          type="button"
          className="aquarium-remote__action"
          onClick={onFeed}
          disabled={empty || feedPending || feedCooldownSeconds > 0}
        >
          <span className="aquarium-remote__action-icon">🍽️</span>

          <strong>
            {feedPending
              ? 'Feeding...'
              : feedCooldownSeconds > 0
                ? `Feed in ${feedCooldownSeconds}s`
                : 'Feed Fish'}
          </strong>

          <small>{feedCooldownSeconds > 0 ? 'Let your fish eat' : 'Drop some food'}</small>
        </button>

        {empty ? (
          <button type="button" className="aquarium-remote__action" onClick={onWatch}>
            <span className="aquarium-remote__action-icon">🌊</span>
            <strong>Watch</strong>
            <small>See your underwater world</small>
          </button>
        ) : (
          <>
            <button type="button" className="aquarium-remote__action" onClick={onAddFish}>
              <span className="aquarium-remote__action-icon">🐟</span>
              <strong>Add Fish</strong>
              <small>Draw, scan or paint</small>
            </button>

            <button
              type="button"
              className="aquarium-remote__action aquarium-remote__action--scan"
              onClick={onViewFish}
            >
              <span className="aquarium-remote__action-icon">🐠</span>
              <strong>My Fish</strong>
              <small>Rename, move or release</small>
            </button>
          </>
        )}
        <button
          type="button"
          className="aquarium-remote__action aquarium-remote__action--scan"
          onClick={onDecorate}
        >
          <span className="aquarium-remote__action-icon">🎨</span>
          <strong>Decorate Aquarium</strong>
          <small>Make your own underwater world</small>
        </button>
      </div>
      {isBroadcasting && (
        <div className="aquarium-remote__broadcast-controls">
          <button
            type="button"
            className="aquarium-remote__end-broadcast aquarium-remote__end-broadcast--ocean"
            onClick={onEndBroadcast}
            disabled={endingBroadcast}
          >
            <span aria-hidden="true">■</span>
            {endingBroadcast ? 'Ending broadcast…' : 'End Broadcast'}
          </button>
        </div>
      )}
    </div>
  );
}
