import { fishApi } from './aquarium-api';
import { fishName } from './fish-name';
import { reportError } from './report-error';
import type { FishCreation } from '../components/FishDrawing/FishDrawingCanvas';

export { AQUARIUM_CAPACITY } from '@aquarium/aquarium-engine/capacity';

async function imageToBlob(image: string): Promise<Blob> {
  const response = await fetch(image);

  if (!response.ok) {
    throw new Error('Failed to prepare fish texture');
  }

  return response.blob();
}

export async function createFish(
  aquariumId: string,
  creation: FishCreation,
  existingFishCount: number,
) {
  let createdId: string | null = null;

  try {
    const created = await fishApi.create({
      name: fishName(creation.name, existingFishCount),
      species:
        creation.type === 'drawn'
          ? 'drawn'
          : creation.model === 'angelfish'
            ? 'angelfish'
            : creation.model === 'guppy'
              ? 'guppy'
              : creation.model === 'finny'
                ? 'finny'
                : 'classic',

      bodyColor: creation.type === 'drawn' ? '#4F9CF9' : creation.bodyColor,

      finColor: creation.type === 'drawn' ? '#3B82F6' : creation.finColor,

      size: creation.size,
      aquariumId,

      // Persist the selected orientation for drawn fish.
      // Existing drawings without this property still work.
      ...(creation.type === 'drawn' &&
        creation.headDirection && {
          headDirection: creation.headDirection,
        }),
    });

    createdId = created.id;

    const image = creation.type === 'drawn' ? creation.image : creation.paintImage;

    if (!image) {
      return created;
    }

    return await fishApi.uploadTexture(created.id, await imageToBlob(image));
  } catch (error) {
    reportError(error);

    if (createdId) {
      try {
        await fishApi.remove(createdId);
      } catch {
        // Preserve the original error.
      }
    }

    throw error;
  }
}
