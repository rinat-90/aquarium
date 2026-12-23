import { createAngelfish3DModel } from './createAngelfish3DModel';
import { createFinny3DModel } from './createFinny3DModel';
import { createFish3DModel } from './createFish3DModel';
import { createGuppy3DModel } from './createGuppy3DModel';
import type { Fish3DModel } from './fish3DModel';
import { createFinnyAnimationController } from './finnyAnimation';

export type FishSpecies = 'classic' | 'angelfish' | 'guppy' | 'finny';

export type CreatedFishModel = {
  fish: Fish3DModel;
  /** Only Finny blinks, bobs and reacts to a tap. */
  finny: ReturnType<typeof createFinnyAnimationController> | null;
};

export function createFishModel(
  species: FishSpecies,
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
  } else if (species === 'angelfish') {
    fish = createAngelfish3DModel();
  } else if (species === 'guppy') {
    fish = createGuppy3DModel();
  } else {
    fish = createFish3DModel();
  }
  fish.setBodyColor(bodyColor);
  fish.setFinColor(finColor);
  if (paintImage) fish.setPaintImage(paintImage);
  return { fish, finny };
}
