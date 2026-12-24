import { formatTime, msg, plural, t } from '../i18n';
import {
  growthStage,
  nextMealAt,
  nextStage,
  type GrowthStage,
  type Meals,
} from '@aquarium/aquarium-engine/growth';

export type GrowthStory = {
  stage: string;
  /** Share of the way to the next stage. Null when there is none. */
  progress: number | null;
  text: string;
};

function daysUntil(stage: GrowthStage['id'], days: number): string {
  switch (stage) {
    case 'young':
      return plural(
        days,
        '{count} more day of food and it is a young fish.',
        '{count} more days of food and it is a young fish.',
      );
    case 'grown':
      return plural(
        days,
        '{count} more day of food and it is grown up.',
        '{count} more days of food and it is grown up.',
      );
    default:
      return plural(
        days,
        '{count} more day of food and it is an old friend.',
        '{count} more days of food and it is an old friend.',
      );
  }
}

function whenItGrowsAgain(next: Date, now: number): string {
  if (next.toDateString() !== new Date(now).toDateString()) {
    return t('It ate today, so feed it again tomorrow.');
  }
  return t('It ate today, so feed it again after {time}.', { time: formatTime(next) });
}

/** How big this fish is and what makes it grow, in words. Null for a fish that does not grow. */
export function growthStory(fish: Meals, now = Date.now()): GrowthStory | null {
  const { meals } = fish;
  if (meals === undefined) return null;

  const stage = growthStage(meals);
  const next = nextStage(meals);
  if (!next)
    return {
      stage: t(stage.name),
      progress: null,
      text: plural(meals, 'Fed on {count} day.', 'Fed on {count} days.'),
    };

  const goal = daysUntil(next.id, next.meals - meals);
  const again = nextMealAt(fish, now);
  return {
    stage: t(stage.name),
    progress: (meals - stage.meals) / (next.meals - stage.meals),
    text: again ? `${goal} ${whenItGrowsAgain(again, now)}` : goal,
  };
}

type Growing = { id: string; name: string; meals?: number };

const NEWS: Record<GrowthStage['id'], [one: string, many: string]> = {
  baby: ['', ''],
  young: [msg('is not a baby anymore'), msg('are not babies anymore')],
  grown: [msg('is grown up now'), msg('are grown up now')],
  'old-friend': [msg('is an old friend now'), msg('are old friends now')],
};

/** Which fish reached a new stage between two looks at the same aquarium. */
export function growthNews(
  before: readonly Growing[],
  after: readonly Growing[],
): { title: string; text: string } | null {
  const mealsBefore = new Map(before.map((fish) => [fish.id, fish.meals]));
  let best: GrowthStage | null = null;
  let names: string[] = [];

  for (const { id, name, meals } of after) {
    const earlier = mealsBefore.get(id);
    if (meals === undefined || earlier === undefined) continue;
    const stage = growthStage(meals);
    if (stage.meals <= growthStage(earlier).meals) continue;
    // The greatest news wins when fish of different ages grow together.
    if (!best || stage.meals > best.meals) {
      best = stage;
      names = [];
    }
    if (stage === best) names.push(name);
  }

  if (!best) return null;
  const [one, many] = NEWS[best.id];
  return {
    title:
      names.length > 2
        ? plural(names.length, '{count} fish', '{count} fish')
        : names.join(t(' and ')),
    text: t(names.length === 1 ? one : many),
  };
}
