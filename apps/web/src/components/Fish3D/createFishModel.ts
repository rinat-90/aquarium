import type { FishSpeciesId } from '../../config/fishSpecies';
import { createAngelfish3DModel } from './createAngelfish3DModel';
import { createBetta3DModel } from './createBetta3DModel';
import { createBlueTang3DModel } from './createBlueTang3DModel';
import { createClownfish3DModel } from './createClownfish3DModel';
import { createFinny3DModel } from './createFinny3DModel';
import { createFish3DModel } from './createFish3DModel';
import { createGoldfish3DModel } from './createGoldfish3DModel';
import { createGuppy3DModel } from './createGuppy3DModel';
import { createJellyfish3DModel } from './createJellyfish3DModel';
import { createNeonTetras3DModel } from './createNeonTetras3DModel';
import { createLionfish3DModel } from './createLionfish3DModel';
import { createOctopus3DModel } from './createOctopus3DModel';
import { createPufferfish3DModel } from './createPufferfish3DModel';
import { createSeaDragon3DModel } from './createSeaDragon3DModel';
import { createSeahorse3DModel } from './createSeahorse3DModel';
import { createShark3DModel } from './createShark3DModel';
import { createStingray3DModel } from './createStingray3DModel';
import { createTurtle3DModel } from './createTurtle3DModel';
import type { Fish3DModel } from './fish3DModel';
import { createFinnyAnimationController } from './finnyAnimation';

const REALISTIC_FISH: Record<Exclude<FishSpeciesId, 'finny'>, () => Fish3DModel> = {
  classic: createFish3DModel,
  angelfish: createAngelfish3DModel,
  guppy: createGuppy3DModel,
  clownfish: createClownfish3DModel,
  'blue-tang': createBlueTang3DModel,
  betta: createBetta3DModel,
  goldfish: createGoldfish3DModel,
  'neon-tetras': createNeonTetras3DModel,
  shark: createShark3DModel,
  stingray: createStingray3DModel,
  octopus: createOctopus3DModel,
  turtle: createTurtle3DModel,
  jellyfish: createJellyfish3DModel,
  seahorse: createSeahorse3DModel,
  'sea-dragon': createSeaDragon3DModel,
  lionfish: createLionfish3DModel,
  pufferfish: createPufferfish3DModel,
};

export type CreatedFishModel = {
  fish: Fish3DModel;
  /** Only Finny blinks, bobs and reacts to a tap. */
  finny: ReturnType<typeof createFinnyAnimationController> | null;
  /** The paint is on the fish. A still picture has to wait for it. */
  painted: Promise<void>;
};

export function createFishModel(
  species: FishSpeciesId,
  bodyColor: string,
  finColor: string,
  paintImage?: string,
): CreatedFishModel {
  let fish: Fish3DModel;
  let finny: CreatedFishModel['finny'] = null;
  if (species === 'finny') {
    const model = createFinny3DModel(bodyColor);
    finny = createFinnyAnimationController(model);
    fish = model;
  } else {
    fish = REALISTIC_FISH[species]();
  }
  fish.setBodyColor(bodyColor);
  fish.setFinColor(finColor);
  const painted = paintImage ? fish.setPaintImage(paintImage) : Promise.resolve();
  return { fish, finny, painted };
}
