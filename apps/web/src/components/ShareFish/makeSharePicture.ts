import { toFishSpecies } from '../../config/fishSpecies';
import type { CreatedFish } from '../../types/fish';
import { renderFishPicture } from '../Fish3D/renderFishPicture';
import { WELCOME_THEME } from '../WelcomeTank/welcomeFish';
import { drawBrandMark } from './brandMark';

/** The shape that messengers show in full. */
const WIDTH = 1200;
const HEIGHT = 630;
/** The box the fish fills, in front of the ship. */
const FISH = { x: 600, y: 285, width: 760, height: 440 };

type Picture = HTMLImageElement | HTMLCanvasElement;

async function loadImage(url: string): Promise<HTMLImageElement> {
  const image = new Image();
  image.src = url;
  await image.decode();
  return image;
}

/** The part of the picture that is not empty. */
function findFish(picture: Picture) {
  const scale = Math.min(1, 300 / Math.max(picture.width, picture.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(picture.width * scale));
  canvas.height = Math.max(1, Math.round(picture.height * scale));
  const context = canvas.getContext('2d', { willReadFrequently: true })!;
  context.drawImage(picture, 0, 0, canvas.width, canvas.height);
  const { data } = context.getImageData(0, 0, canvas.width, canvas.height);

  let left = canvas.width;
  let top = canvas.height;
  let right = -1;
  let bottom = -1;
  for (let y = 0; y < canvas.height; y += 1) {
    for (let x = 0; x < canvas.width; x += 1) {
      if (data[(y * canvas.width + x) * 4 + 3] < 24) continue;
      left = Math.min(left, x);
      right = Math.max(right, x);
      top = Math.min(top, y);
      bottom = Math.max(bottom, y);
    }
  }
  if (right < 0) return { x: 0, y: 0, width: picture.width, height: picture.height };
  return {
    x: left / scale,
    y: top / scale,
    width: (right - left + 1) / scale,
    height: (bottom - top + 1) / scale,
  };
}

/** The fish, large, in front of the sunken ship. */
export async function makeSharePicture(fish: CreatedFish): Promise<Blob> {
  const [scene, picture] = await Promise.all([
    loadImage(`/scenes/${WELCOME_THEME.id}.webp`),
    fish.type === 'drawn'
      ? loadImage(fish.image)
      : renderFishPicture({ ...fish, species: toFishSpecies(fish.model), size: 1 }, 1024),
    // Without its font the mark would be drawn in another one.
    document.fonts?.load("600 32px 'Onest Variable'").catch(() => undefined),
  ]);

  const canvas = document.createElement('canvas');
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const context = canvas.getContext('2d')!;

  const cover = Math.max(WIDTH / scene.width, HEIGHT / scene.height);
  context.drawImage(
    scene,
    (WIDTH - scene.width * cover) / 2,
    // The seabed matters more than the surface.
    (HEIGHT - scene.height * cover) * 0.8,
    scene.width * cover,
    scene.height * cover,
  );

  const part = findFish(picture);
  const scale = Math.min(FISH.width / part.width, FISH.height / part.height);
  const width = part.width * scale;
  const height = part.height * scale;
  context.save();
  context.translate(FISH.x, FISH.y);
  if (fish.type === 'drawn' && fish.headDirection === 'left') context.scale(-1, 1);
  context.shadowColor = 'rgba(2, 24, 40, 0.45)';
  context.shadowBlur = 36;
  context.shadowOffsetY = 18;
  context.drawImage(
    picture,
    part.x,
    part.y,
    part.width,
    part.height,
    -width / 2,
    -height / 2,
    width,
    height,
  );
  context.restore();

  drawBrandMark(context);

  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('Could not make the picture'))),
      'image/jpeg',
      0.88,
    ),
  );
}
