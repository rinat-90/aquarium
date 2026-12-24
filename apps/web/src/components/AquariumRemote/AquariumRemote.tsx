import type { ComponentProps } from 'react';

import { AquariumWindow } from '../AquariumWindow/AquariumWindow';
import { Button } from '../ui/Button';
import { Icon } from '../ui/Icon';
import { SwitchRow } from '../ui/SwitchRow';
import { RemoteBodySkeleton } from '../skeletons/PageSkeletons';
import { Skeleton } from '../ui/Skeleton';
import './AquariumRemote.css';

type RemoteFish = {
  id: string;
  name?: string | null;
  size: number;
};

type AquariumRemoteProps = {
  /** The aquarium and its fish are not here yet. */
  loading: boolean;
  name: string;
  /** What the picture shows, or null when it could not be loaded. */
  picture: ComponentProps<typeof AquariumWindow>['aquarium'] | null;
  fish: RemoteFish[];
  /** How many fish grow when they are fed now. */
  readyToGrow: number;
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
  /** Null while it is on a TV, or while that is not known. */
  onShowOnTv: (() => void) | null;
  onDecorate: () => void;
  guestsAllowed: boolean;
  evening: boolean;
  onEvening: (on: boolean) => void;
  tvSound: boolean;
  onTvSound: (on: boolean) => void;
};

export function AquariumRemote({
  loading,
  name,
  picture,
  fish,
  readyToGrow,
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
  onShowOnTv,
  onDecorate,
  guestsAllowed,
  evening,
  onEvening,
  tvSound,
  onTvSound,
}: AquariumRemoteProps) {
  const empty = fish.length === 0;

  return (
    <div className="aquarium-remote">
      <header className="aquarium-remote__header">
        <button
          type="button"
          className="ui-icon-button"
          onClick={onBack}
          aria-label="Back to aquariums"
        >
          <Icon name="back" />
        </button>
        <h1>{loading ? <Skeleton shape="text" width="7em" /> : name}</h1>
        <button
          type="button"
          className="ui-icon-button"
          onClick={onSettings}
          aria-label="Aquarium settings"
        >
          <Icon name="settings" />
        </button>
      </header>

      {loading ? (
        <RemoteBodySkeleton />
      ) : (
        <>
          <button
            type="button"
            className={`aquarium-remote__watch${evening ? ' is-evening' : ''}`}
            onClick={onWatch}
          >
            {picture ? (
              <AquariumWindow aquarium={picture} sizes="100vw" eager />
            ) : (
              <span className="aquarium-remote__loading" />
            )}
            <span className="aquarium-remote__watch-label">
              {isBroadcasting ? 'Play on TV' : 'Play'}
              <Icon name="next" size={18} />
            </span>
          </button>

          <div className="aquarium-remote__main">
            {empty ? (
              <Button onClick={onAddFish}>
                <Icon name="fish" />
                Make your first fish
              </Button>
            ) : (
              <>
                <Button onClick={onFeed} disabled={feedPending || feedCooldownSeconds > 0}>
                  <Icon name="food" />
                  {feedPending
                    ? 'Feeding…'
                    : feedCooldownSeconds > 0
                      ? `Feed in ${feedCooldownSeconds}s`
                      : 'Feed'}
                </Button>
                <Button variant="secondary" onClick={onAddFish}>
                  <Icon name="fish" />
                  Add fish
                </Button>
              </>
            )}
          </div>

          {readyToGrow > 0 && (
            <p className="aquarium-remote__grow">
              {readyToGrow === 1
                ? '1 fish will grow when you feed it.'
                : `${readyToGrow} fish will grow when you feed them.`}
            </p>
          )}

          <div className="aquarium-remote__list">
            {onShowOnTv && (
              <button type="button" onClick={onShowOnTv}>
                <Icon name="tv" />
                <span>Show on TV</span>
                <Icon name="next" size={18} />
              </button>
            )}
            <SwitchRow icon="moon" label="Evening mode" on={evening} onChange={onEvening} />
            {!empty && (
              <button type="button" onClick={onViewFish}>
                <Icon name="list" />
                <span>My fish</span>
                <small>{fish.length}</small>
                <Icon name="next" size={18} />
              </button>
            )}
            <button type="button" onClick={onDecorate}>
              <Icon name="decorate" />
              <span>Decorate</span>
              <Icon name="next" size={18} />
            </button>
            <button type="button" onClick={onSettings}>
              <Icon name="user" />
              <span>Guests</span>
              <small>{guestsAllowed ? 'On' : 'Off'}</small>
              <Icon name="next" size={18} />
            </button>
          </div>

          {isBroadcasting && (
            <div className="aquarium-remote__tv">
              <span>On TV now</span>
              <button
                type="button"
                className="ui-icon-button"
                onClick={() => onTvSound(!tvSound)}
                aria-label="Sound on TV"
                aria-pressed={tvSound}
              >
                <Icon name={tvSound ? 'sound' : 'soundOff'} />
              </button>
              <Button variant="secondary" onClick={onEndBroadcast} disabled={endingBroadcast}>
                {endingBroadcast ? 'Pausing…' : 'Pause'}
              </Button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
