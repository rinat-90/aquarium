import {
  growthStage,
  nextMealAt,
  nextStage,
  type GrowthStage,
  type Meals,
} from '@aquarium/aquarium-engine/growth';

const BECOMES: Record<GrowthStage['id'], string> = {
  baby: 'a baby',
  young: 'a young fish',
  grown: 'grown up',
  'old-friend': 'an old friend',
};

export type GrowthStory = {
  stage: string;
  /** Share of the way to the next stage. Null when there is none. */
  progress: number | null;
  text: string;
};

function whenItGrowsAgain(next: Date, now: number): string {
  if (next.toDateString() !== new Date(now).toDateString()) return 'tomorrow';
  return `after ${next.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}`;
}

/** How big this fish is and what makes it grow, in words. Null for a fish that does not grow. */
export function growthStory(fish: Meals, now = Date.now()): GrowthStory | null {
  const { meals } = fish;
  if (meals === undefined) return null;

  const stage = growthStage(meals);
  const next = nextStage(meals);
  if (!next) return { stage: stage.name, progress: null, text: `Fed on ${meals} days.` };

  const left = next.meals - meals;
  const goal = `${left} more ${left === 1 ? 'day' : 'days'} of food and it is ${BECOMES[next.id]}.`;
  const again = nextMealAt(fish, now);
  return {
    stage: stage.name,
    progress: (meals - stage.meals) / (next.meals - stage.meals),
    text: again ? `${goal} It ate today, so feed it again ${whenItGrowsAgain(again, now)}.` : goal,
  };
}

type Growing = { id: string; name: string; meals?: number };

const NEWS: Record<GrowthStage['id'], [one: string, many: string]> = {
  baby: ['', ''],
  young: ['is not a baby anymore', 'are not babies anymore'],
  grown: ['is grown up now', 'are grown up now'],
  'old-friend': ['is an old friend now', 'are old friends now'],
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
    title: names.length > 2 ? `${names.length} fish` : names.join(' and '),
    text: names.length === 1 ? one : many,
  };
}
