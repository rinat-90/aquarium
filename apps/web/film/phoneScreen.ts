import { between, makeCanvas } from './textures';

const WIDTH = 720;
const HEIGHT = 1592;
/** The same frame as in the app: 5% from the sides, 30% from the top, 40% high. */
const CAMERA = { x: 0, y: 150, width: WIDTH, height: 1190 };
const GUIDE = {
  x: CAMERA.x + CAMERA.width * 0.05,
  y: CAMERA.y + CAMERA.height * 0.3,
  width: CAMERA.width * 0.9,
  height: CAMERA.height * 0.4,
};
export const VIEW_ASPECT = CAMERA.width / CAMERA.height;

/** Seconds after the phone comes in. */
export const PHOTO_AT = 2.05;
const CUT_AT = 2.35;
const CUT_DONE = 3.05;
const ALIVE_AT = 3.0;
const LEAVES_AT = 3.75;

export type PhoneScreen = ReturnType<typeof createPhoneScreen>;

/** The scan page of the app, as far as a visitor needs to see it. */
export function createPhoneScreen() {
  const { canvas, context } = makeCanvas(WIDTH, HEIGHT);
  const photo = makeCanvas(CAMERA.width, Math.round(CAMERA.height));
  let fish: HTMLImageElement | null = null;
  /** Where the fish is in the photo, so that only the paper disappears. */
  let box = { x: 0, y: 0, width: 1, height: 1 };

  const drawBrackets = (alpha: number) => {
    const { x, y, width, height } = GUIDE;
    const arm = 54;
    context.save();
    context.globalAlpha = alpha;
    context.strokeStyle = '#fff';
    context.lineWidth = 8;
    context.lineCap = 'round';
    context.lineJoin = 'round';
    for (const [cx, cy, dx, dy] of [
      [x, y, 1, 1],
      [x + width, y, -1, 1],
      [x, y + height, 1, -1],
      [x + width, y + height, -1, -1],
    ]) {
      context.beginPath();
      context.moveTo(cx + arm * dx, cy);
      context.lineTo(cx, cy);
      context.lineTo(cx, cy + arm * dy);
      context.stroke();
    }
    context.restore();
  };

  /** The tail swings most and the head hardly, as in the aquarium. */
  const drawFish = (time: number) => {
    if (!fish) return;
    const alive = between(time, ALIVE_AT, ALIVE_AT + 0.5);
    const leaving = Math.max(0, time - LEAVES_AT);
    const gone = leaving * leaving;
    const phase = time * (9 + leaving * 5);
    const grow = 1 + alive * 0.06;
    const slices = 160;
    context.save();
    context.translate(
      box.x + box.width / 2 - alive * (1 - Math.min(1, leaving * 2)) * 14 + gone * 640,
      box.y + box.height / 2 + Math.sin(time * 4) * 8 * alive - gone * 420,
    );
    context.rotate(-Math.min(0.5, leaving * 0.8));
    context.scale(grow, grow);
    for (let i = 0; i < slices; i += 1) {
      const u = i / slices;
      const bend = (1 - u) ** 1.7;
      const swing = Math.sin(phase + (1 - u) * 2.6);
      const squeeze = 1 - alive * bend * 0.16 * (0.5 + 0.5 * swing);
      const sw = fish.naturalWidth / slices;
      context.drawImage(
        fish,
        i * sw,
        0,
        sw + 1,
        fish.naturalHeight,
        (u - 0.5) * box.width * squeeze + (1 - squeeze) * box.width * 0.5 * (1 - u) * 0.6,
        -box.height / 2 + swing * bend * 17 * alive,
        box.width / slices + 1.2,
        box.height,
      );
    }
    context.restore();
  };

  return {
    canvas,
    guide: GUIDE,

    /** Freezes the picture and returns the part inside the guide, as the app does. */
    async takePhoto(view: CanvasImageSource): Promise<File> {
      photo.context.drawImage(view, 0, 0, photo.canvas.width, photo.canvas.height);
      const crop = makeCanvas(GUIDE.width * 2, GUIDE.height * 2);
      const source = view as HTMLCanvasElement;
      const k = source.width / CAMERA.width;
      crop.context.drawImage(
        source,
        (GUIDE.x - CAMERA.x) * k,
        (GUIDE.y - CAMERA.y) * k,
        GUIDE.width * k,
        GUIDE.height * k,
        0,
        0,
        crop.canvas.width,
        crop.canvas.height,
      );
      const blob = await new Promise<Blob>((resolve) =>
        crop.canvas.toBlob((result) => resolve(result!), 'image/jpeg', 0.95),
      );
      return new File([blob], 'fish-drawing.jpg', { type: 'image/jpeg' });
    },

    setFish(image: HTMLImageElement, place: typeof box) {
      fish = image;
      box = place;
    },

    draw(time: number, view: CanvasImageSource) {
      const cut = between(time, CUT_AT, CUT_DONE);
      context.fillStyle = '#081921';
      context.fillRect(0, 0, WIDTH, HEIGHT);

      // The water of the app shows where the paper was.
      const water = context.createLinearGradient(0, CAMERA.y, 0, CAMERA.y + CAMERA.height);
      water.addColorStop(0, '#1b87ab');
      water.addColorStop(0.55, '#11617f');
      water.addColorStop(1, '#0b3d55');
      context.save();
      context.beginPath();
      context.roundRect(CAMERA.x, CAMERA.y, CAMERA.width, CAMERA.height, 26);
      context.clip();
      context.fillStyle = water;
      context.fillRect(CAMERA.x, CAMERA.y, CAMERA.width, CAMERA.height);

      context.globalAlpha = 1 - cut;
      context.drawImage(
        time < PHOTO_AT ? view : photo.canvas,
        CAMERA.x,
        CAMERA.y,
        CAMERA.width,
        CAMERA.height,
      );
      context.globalAlpha = 1;
      if (time >= CUT_AT) drawFish(time);
      drawBrackets(1 - cut);

      const flash = time < PHOTO_AT ? 0 : 1 - between(time, PHOTO_AT, PHOTO_AT + 0.32);
      context.fillStyle = `rgba(255,255,255,${flash * 0.9})`;
      context.fillRect(CAMERA.x, CAMERA.y, CAMERA.width, CAMERA.height);
      context.restore();

      context.fillStyle = '#fff';
      context.font = "650 40px 'Onest Variable'";
      context.textAlign = 'center';
      context.fillText('Scan your fish', WIDTH / 2, 98);
      const pressed = time > PHOTO_AT - 0.14 && time < PHOTO_AT + 0.12 ? 0.86 : 1;
      context.lineWidth = 9;
      context.strokeStyle = '#fff';
      context.beginPath();
      context.arc(WIDTH / 2, 1462, 68, 0, Math.PI * 2);
      context.stroke();
      context.beginPath();
      context.arc(WIDTH / 2, 1462, 52 * pressed, 0, Math.PI * 2);
      context.fill();
    },
  };
}
