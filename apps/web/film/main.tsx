import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import '@fontsource-variable/onest';

import { ThreeAquariumView } from '../src/components/Aquarium3D/ThreeAquariumView';
import { RESIDENTS, WELCOME_APPEARANCE } from '../src/components/WelcomeTank/welcomeFish';
import { cutOutDrawing } from '../src/lib/image-processing/cutOutDrawing';
import { enhanceScannedFish } from '../src/lib/image-processing/enhanceScannedFish';
import type { CreatedFish } from '../src/types/fish';
import { createLivingRoom } from './livingRoom';
import { createPhoneScreen, PHOTO_AT, VIEW_ASPECT } from './phoneScreen';
import { FPS, HEIGHT, SHOTS, WIDTH } from './shots.ts';
import { createTable } from './table';
import { makeCanvas } from './textures';

declare global {
  interface Window {
    stepClock: (milliseconds: number) => void;
    seedRandom: (value: number) => void;
  }
}

const FRAME = 1 / FPS;
const params = new URLSearchParams(location.search);
/** For a quick look: draw only every so many frames. */
const every = Number(params.get('every') ?? 1);
const only = params.get('shot');

const send = async (path: string, body: Blob | string) => {
  const response = await fetch(`/film-output/${path}`, { method: 'POST', body });
  if (!response.ok) throw new Error(`Could not save ${path}`);
};
/** Real time, for pictures that load outside the clock of the film. */
const wait = (milliseconds: number) =>
  new Promise((resolve) => window.setTimeout(resolve, milliseconds));

const loadImage = async (url: string) => {
  const image = new Image();
  image.src = url;
  await image.decode();
  return image;
};

/** The words lie over the finished shots, so they also fit over real footage. */
async function sendCaptions() {
  for (const shot of SHOTS) {
    const { canvas, context } = makeCanvas(WIDTH, HEIGHT);
    context.textAlign = 'center';
    context.fillStyle = '#fff';
    const write = (text: string, y: number, size: number, weight: number) => {
      context.font = `${weight} ${size}px 'Onest Variable'`;
      context.letterSpacing = `${-size * 0.03}px`;
      context.shadowColor = 'rgba(2, 20, 32, 0.75)';
      context.shadowBlur = size * 0.5;
      context.fillText(text, WIDTH / 2, y);
      context.fillText(text, WIDTH / 2, y);
    };
    const shade = context.createLinearGradient(0, HEIGHT * 0.76, 0, HEIGHT);
    shade.addColorStop(0, 'rgba(4,22,32,0)');
    shade.addColorStop(1, 'rgba(4,22,32,0.66)');
    context.fillStyle = shade;
    context.fillRect(0, 0, WIDTH, HEIGHT);
    context.fillStyle = '#fff';
    write(shot.caption, HEIGHT - 78, 78, 680);
    await sendCanvas(`${shot.id}.png`, canvas);
  }

  const { canvas, context } = makeCanvas(WIDTH, HEIGHT);
  // The fish swims on below the words.
  const shade = context.createLinearGradient(0, 0, 0, HEIGHT * 0.72);
  shade.addColorStop(0, 'rgba(4, 30, 48, 0.72)');
  shade.addColorStop(0.55, 'rgba(4, 30, 48, 0.5)');
  shade.addColorStop(1, 'rgba(4, 30, 48, 0)');
  context.fillStyle = shade;
  context.fillRect(0, 0, WIDTH, HEIGHT);
  context.textAlign = 'center';
  context.fillStyle = '#fff';
  context.shadowColor = 'rgba(2, 20, 32, 0.6)';
  context.shadowBlur = 40;
  context.font = "700 128px 'Onest Variable'";
  context.letterSpacing = '-6px';
  context.fillText('Draw a fish.', WIDTH / 2, 186);
  context.fillText('Watch it swim.', WIDTH / 2, 316);
  context.font = "620 62px 'Onest Variable'";
  context.letterSpacing = '-1px';
  context.fillStyle = '#ffc48a';
  context.fillText('drawarium.app', WIDTH / 2, 412);
  await sendCanvas('end.png', canvas);
}

async function sendCanvas(path: string, canvas: HTMLCanvasElement) {
  const type = path.endsWith('.png') ? 'image/png' : 'image/jpeg';
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, 0.97));
  await send(path, blob!);
}

async function film() {
  await document.fonts.load("700 40px 'Onest Variable'");
  await sendCaptions();

  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  renderer.setSize(WIDTH, HEIGHT);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.VSMShadowMap;
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1;
  const environment = new THREE.PMREMGenerator(renderer).fromScene(
    new RoomEnvironment(),
    0.04,
  ).texture;

  const frame = makeCanvas(WIDTH, HEIGHT);
  const save = async (shot: string, index: number, source: HTMLCanvasElement) => {
    frame.context.drawImage(source, 0, 0, WIDTH, HEIGHT);
    await sendCanvas(`${shot}/${String(index).padStart(4, '0')}.jpg`, frame.canvas);
  };
  const [drawShot, scanShot, tvShot] = SHOTS;
  const framesOf = (seconds: number) => Math.round(seconds * FPS);

  // 1. The drawing.
  const table = createTable(renderer, environment);
  for (let i = 0; i < framesOf(drawShot.seconds); i += 1) {
    table.draw(i * FRAME, drawShot.seconds, FRAME);
    if (i % every || (only && only !== drawShot.id)) continue;
    renderer.render(table.scene, table.camera);
    await save(drawShot.id, i, renderer.domElement);
  }

  // 2. The photo. The app itself cuts the fish out of it.
  const screen = createPhoneScreen();
  table.usePhone(screen);
  const viewHeight = Math.round(1440 / VIEW_ASPECT);
  const view = makeCanvas(1440, viewHeight);
  table.phoneCamera.aspect = VIEW_ASPECT;
  table.phoneCamera.updateProjectionMatrix();
  const lookThroughPhone = (time: number) => {
    renderer.setSize(1440, viewHeight);
    table.renderPhoneView(time);
    view.context.drawImage(renderer.domElement, 0, 0);
    renderer.setSize(WIDTH, HEIGHT);
  };
  let cutOut = '';
  for (let i = 0; i < framesOf(scanShot.seconds); i += 1) {
    const time = i * FRAME;
    const isPhoto = !cutOut && time >= PHOTO_AT;
    if (!isPhoto && (i % every || (only && only !== scanShot.id))) continue;
    table.scan(time, scanShot.seconds);
    if (!cutOut) lookThroughPhone(time);
    if (isPhoto) {
      const file = await screen.takePhoto(view.canvas);
      await send('photo.jpg', file);
      const result = await cutOutDrawing(file);
      cutOut = await enhanceScannedFish(result, 1.35);
      await send('cut-out.png', await (await fetch(cutOut)).blob());
      screen.setFish(await loadImage(cutOut), await findPlace(file, result, screen.guide));
    }
    table.scan(time, scanShot.seconds);
    screen.draw(time, view.canvas);
    renderer.render(table.scene, table.camera);
    await save(scanShot.id, i, renderer.domElement);
  }

  // 3. The real aquarium, on a TV in a living room.
  if (only && only !== tvShot.id) return;
  const tank = makeCanvas(WIDTH, HEIGHT);
  const showTank = (canvas: HTMLCanvasElement) =>
    tank.context.drawImage(canvas, 0, 0, WIDTH, HEIGHT);
  let caption = { shown: false, opacity: 0 };
  const root = createRoot(document.getElementById('tank')!);
  const showFish = (fish: CreatedFish[]) =>
    flushSync(() =>
      root.render(
        <ThreeAquariumView
          createdFish={fish}
          aquariumId="film"
          appearance={WELCOME_APPEARANCE}
          embedded
          interactive={false}
          showDebugStats={false}
          onIntroduction={(introduced) => {
            caption = { ...caption, shown: introduced !== null };
          }}
          recording={{ onFrame: showTank }}
        />,
      ),
    );
  // Decides how everyone swims. This one brings the new fish in from the left,
  // because it left the phone on the right.
  window.seedRandom(Number(params.get('seed') ?? 2));
  // The others have been swimming for a while.
  const company = RESIDENTS.filter((fish) => fish.type === '3d');
  showFish(company);
  await wait(4000);
  for (let i = 0; i < 9 * FPS; i += 1) {
    window.stepClock(1000 * FRAME);
    if (i % 30 === 0) await wait(30);
  }

  const room = createLivingRoom(environment, tank.canvas, table.page);
  const newFish: CreatedFish = {
    id: 'film-fish',
    type: 'drawn',
    name: 'Bubbles',
    image: cutOut,
    size: 1.3,
    headDirection: 'right',
    createdAt: new Date().toISOString(),
  };
  for (let i = 0; i < framesOf(tvShot.seconds); i += 1) {
    const time = i * FRAME;
    if (i === Math.round(0.45 * FPS)) {
      window.seedRandom(Number(params.get('seed') ?? 2));
      showFish([...company, newFish]);
      await wait(1500);
    }
    window.stepClock(1000 * FRAME);
    // The name the TV shows under a new fish.
    caption.opacity = Math.max(
      0,
      Math.min(1, caption.opacity + (caption.shown ? 1 : -1) * (FRAME / 0.7)),
    );
    if (i % every) continue;
    if (caption.opacity > 0) {
      const { context } = tank;
      context.save();
      context.globalAlpha = caption.opacity;
      const shade = context.createLinearGradient(0, HEIGHT * 0.76, 0, HEIGHT);
      shade.addColorStop(0, 'rgba(4,18,26,0)');
      shade.addColorStop(1, 'rgba(4,18,26,0.72)');
      context.fillStyle = shade;
      context.fillRect(0, 0, WIDTH, HEIGHT);
      context.fillStyle = '#fff';
      context.textAlign = 'center';
      context.font = "650 96px 'Onest Variable'";
      context.fillText(newFish.name, WIDTH / 2, HEIGHT - 84);
      context.restore();
    }
    room.update(time, 3.3, 7);
    renderer.render(room.scene, room.camera);
    await save(tvShot.id, i, renderer.domElement);
  }
}

/** The cut-out is trimmed. This finds where in the photo it came from. */
async function findPlace(
  photo: File,
  cutOut: string,
  guide: { x: number; y: number; width: number; height: number },
) {
  const [whole, part] = [await createImageBitmap(photo), await loadImage(cutOut)];
  // Compare small versions: the fish is where the two differ least.
  const small = makeCanvas(160, Math.round((160 * whole.height) / whole.width));
  small.context.drawImage(whole, 0, 0, small.canvas.width, small.canvas.height);
  const target = small.context.getImageData(0, 0, small.canvas.width, small.canvas.height);
  let best = { error: Infinity, x: 0, y: 0, width: 1, height: 1 };
  for (let scale = 0.5; scale <= 1.001; scale += 0.02) {
    const width = Math.round(160 * scale);
    const height = Math.round((width * part.naturalHeight) / part.naturalWidth);
    if (height > target.height) continue;
    const piece = makeCanvas(width, height);
    piece.context.drawImage(part, 0, 0, width, height);
    const pixels = piece.context.getImageData(0, 0, width, height).data;
    for (let y = 0; y <= target.height - height; y += 1) {
      for (let x = 0; x <= target.width - width; x += 1) {
        let error = 0;
        let count = 0;
        for (let k = 0; k < pixels.length; k += 28) {
          if (pixels[k + 3] < 200) continue;
          const p = k / 4;
          const at = ((y + Math.floor(p / width)) * target.width + x + (p % width)) * 4;
          for (let c = 0; c < 3; c += 1) error += Math.abs(pixels[k + c] - target.data[at + c]);
          count += 1;
        }
        // A larger piece that fits as well is the better answer.
        error = error / count / scale;
        if (error < best.error) best = { error, x, y, width, height };
      }
    }
  }
  const k = guide.width / target.width;
  return {
    x: guide.x + best.x * k,
    y: guide.y + best.y * k,
    width: best.width * k,
    height: best.height * k,
  };
}

film().then(
  () => send('done', 'ok'),
  (error: unknown) =>
    send('failed', error instanceof Error ? `${error.message}\n${error.stack}` : String(error)),
);
