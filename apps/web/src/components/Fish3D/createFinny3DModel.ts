import { loadPaint } from './loadPaint';
import * as THREE from 'three';
import type { Fish3DModel } from './fish3DModel';

/** Finny is a cartoon with separate moving parts, unlike the realistic fish. */
export type FinnyModel = Fish3DModel & {
  tail: THREE.Mesh;
  leftFin: THREE.Mesh;
  rightFin: THREE.Mesh;
};

const finnyBlinkParts = new WeakMap<FinnyModel, Array<{ mesh: THREE.Mesh; baseY: number }>>();

/** Animate only Finny's eye meshes; no per-frame allocations or React updates. */
export function animateFinny3DModel(fish: FinnyModel, seconds: number): void {
  const parts = finnyBlinkParts.get(fish);
  if (!parts) return;
  // One quick blink every ~4.7 seconds; first blink after 2.8 seconds.
  const phase = (((seconds - 2.8) % 4.7) + 4.7) % 4.7;
  const distance = Math.abs(phase - 0.12);
  const closed = Math.max(0, 1 - distance / 0.12);
  const scale = 1 - 0.94 * Math.sin((closed * Math.PI) / 2);
  for (const { mesh, baseY } of parts) mesh.scale.y = baseY * scale;
}

const BODY_WIDTH = 1024;
const BODY_HEIGHT = 512;

// For every pixel of the body: how far to blend towards the warm top color, the
// navy border and the white stripe. It does not depend on the chosen color, and
// it is most of the work, so all Finnies share it.
let bodyBlend: Float32Array | null = null;

function getBodyBlend(): Float32Array {
  if (bodyBlend) return bodyBlend;
  const smooth = (a: number, b: number, x: number) => {
    const t = THREE.MathUtils.clamp((x - a) / (b - a), 0, 1);
    return t * t * (3 - 2 * t);
  };
  const bands: readonly (readonly [number, number])[] = [
    [0.02, 0.125],
    [-0.58, 0.07],
  ];
  const blend = new Float32Array(BODY_WIDTH * BODY_HEIGHT * 3);
  for (let py = 0; py < BODY_HEIGHT; py++) {
    // Canvas top is UV v=1; sphere y=cos(theta).
    const theta = (Math.PI * (py + 0.5)) / BODY_HEIGHT;
    const y = Math.cos(theta);
    const radial = Math.sin(theta);
    // The far side mirrors the near one.
    for (let px = 0; px < BODY_WIDTH / 2; px++) {
      const phi = (Math.PI * 2 * (px + 0.5)) / BODY_WIDTH;
      const sphereX = -Math.cos(phi) * radial;
      const t = smooth(-0.85, 0.48, sphereX);
      const x = sphereX * 0.91 + 0.085 * Math.exp(-Math.pow((sphereX - 0.48) / 0.38, 2));
      const bodyY = y * 1.03 * (0.76 + 0.24 * t);
      // Gentle curved stripes, behind the facial features. They never overlap.
      const bandX = x + 0.045 * (1 - Math.abs(bodyY));
      let outer = 0;
      let inner = 0;
      for (const [center, halfWidth] of bands) {
        const distance = Math.abs(bandX - center);
        outer = Math.max(outer, 1 - smooth(halfWidth + 0.013, halfWidth + 0.029, distance));
        inner = Math.max(inner, 1 - smooth(halfWidth - 0.023, halfWidth - 0.006, distance));
      }
      for (const column of [px, BODY_WIDTH - 1 - px]) {
        const i = (py * BODY_WIDTH + column) * 3;
        blend[i] = smooth(-0.8, 0.9, bodyY) * 0.28;
        blend[i + 1] = outer;
        blend[i + 2] = inner;
      }
    }
  }
  bodyBlend = blend;
  return blend;
}

// Colors are mixed in linear light, but a canvas holds sRGB bytes.
let srgbBytes: Uint8Array | null = null;

function getSrgbBytes(): Uint8Array {
  if (!srgbBytes) {
    srgbBytes = new Uint8Array(4097);
    const color = new THREE.Color();
    for (let i = 0; i <= 4096; i++) {
      color.setRGB(i / 4096, 0, 0).convertLinearToSRGB();
      srgbBytes[i] = Math.round(color.r * 255);
    }
  }
  return srgbBytes;
}

// The last few body pictures, for a tank with several Finnies in one color.
const MAX_BODY_PICTURES = 4;
const bodyPictures = new Map<string, HTMLCanvasElement>();

function getBodyPicture(color: string): HTMLCanvasElement {
  const known = bodyPictures.get(color);
  if (known) return known;

  const canvas = document.createElement('canvas');
  canvas.width = BODY_WIDTH;
  canvas.height = BODY_HEIGHT;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Finny body canvas unavailable');
  const blend = getBodyBlend();
  const bytes = getSrgbBytes();
  const image = context.createImageData(BODY_WIDTH, BODY_HEIGHT);
  const base = new THREE.Color('#e96c21').lerp(new THREE.Color(color), 0.77).toArray();
  const warm = new THREE.Color('#ffc24b').toArray();
  const border = new THREE.Color('#183854').toArray();
  const stripe = new THREE.Color('#fff9ed').toArray();
  for (let i = 0; i < BODY_WIDTH * BODY_HEIGHT; i++) {
    const light = blend[i * 3];
    const outer = blend[i * 3 + 1];
    const inner = blend[i * 3 + 2];
    for (let channel = 0; channel < 3; channel++) {
      let value = base[channel] + (warm[channel] - base[channel]) * light;
      value += (border[channel] - value) * outer;
      value += (stripe[channel] - value) * inner;
      image.data[i * 4 + channel] = bytes[Math.round(value * 4096)];
    }
    image.data[i * 4 + 3] = 255;
  }
  context.putImageData(image, 0, 0);

  bodyPictures.set(color, canvas);
  if (bodyPictures.size > MAX_BODY_PICTURES) {
    const oldest = bodyPictures.keys().next().value;
    if (oldest !== undefined) bodyPictures.delete(oldest);
  }
  return canvas;
}

/** Finny mascot v7. Forward is +X; the camera initially sees the +Z side. */
export function createFinny3DModel(bodyColor = '#ff941b'): FinnyModel {
  const group = new THREE.Group();
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const textures: THREE.Texture[] = [];
  const geo = <T extends THREE.BufferGeometry>(value: T): T => (geometries.push(value), value);
  const mat = <T extends THREE.Material>(value: T): T => (materials.push(value), value);
  const tex = <T extends THREE.Texture>(value: T): T => (textures.push(value), value);
  const standard = (color: string, roughness = 0.48) =>
    mat(new THREE.MeshStandardMaterial({ color, roughness, metalness: 0, side: THREE.DoubleSide }));

  const navy = standard('#123453');
  const finColorMaterial = standard('#ff9a21');
  const orangeDetail = standard('#ff941b');
  const white = standard('#fffaf1', 0.3);
  const iris = standard('#1589d7', 0.2);
  const pupil = standard('#08223a', 0.16);
  const mouthColor = standard('#602436');
  const tongue = standard('#ff7280');
  const shine = mat(new THREE.MeshBasicMaterial({ color: '#ffffff' }));

  // Single compact, round clownfish body: generous forehead and cheeks,
  // short tapered peduncle. Front is +X; body and paint share the same UVs.
  const bodyGeometry = geo(new THREE.SphereGeometry(1, 64, 40));
  const positions = bodyGeometry.getAttribute('position');
  for (let i = 0; i < positions.count; i++) {
    const x = positions.getX(i);
    const t = THREE.MathUtils.smoothstep(x, -0.85, 0.48);
    const width = 0.76 + 0.24 * t;
    const forwardCheek = 0.085 * Math.exp(-Math.pow((x - 0.48) / 0.38, 2));
    positions.setXYZ(
      i,
      x * 0.91 + forwardCheek,
      positions.getY(i) * 1.03 * width,
      positions.getZ(i) * 0.98 * width,
    );
  }
  positions.needsUpdate = true;
  bodyGeometry.computeVertexNormals();

  // Draw stripes per texture pixel using the *same parametric coordinates*
  // as SphereGeometry. Unlike vertex colors, the band edges remain smooth
  // even when they fall between mesh vertices. No overlapping stripe meshes.
  const bodyCanvas = document.createElement('canvas');
  bodyCanvas.width = 1024;
  bodyCanvas.height = 512;
  const bodyContext = bodyCanvas.getContext('2d');
  if (!bodyContext) throw new Error('Finny body canvas unavailable');
  let drawnColor = '';
  const redrawBody = (color: string) => {
    drawnColor = color;
    bodyContext.drawImage(getBodyPicture(color), 0, 0);
  };
  redrawBody(bodyColor);
  const bodyTexture = tex(new THREE.CanvasTexture(bodyCanvas));
  bodyTexture.colorSpace = THREE.SRGBColorSpace;
  const bodyMaterial = mat(new THREE.MeshStandardMaterial({ map: bodyTexture, roughness: 0.46 }));
  const body = new THREE.Mesh(bodyGeometry, bodyMaterial);
  body.name = 'fish-paintable-body';
  group.add(body);

  const paintCanvas = document.createElement('canvas');
  paintCanvas.width = 1024;
  paintCanvas.height = 512;
  const paintContext = paintCanvas.getContext('2d');
  if (!paintContext) throw new Error('Finny paint canvas unavailable');
  const paintTexture = tex(new THREE.CanvasTexture(paintCanvas));
  paintTexture.colorSpace = THREE.SRGBColorSpace;
  const paintMaterial = mat(
    new THREE.MeshBasicMaterial({
      map: paintTexture,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      side: THREE.FrontSide,
    }),
  );
  const paintGeometry = geo(bodyGeometry.clone());
  paintGeometry.scale(1.008, 1.008, 1.008);
  const paintLayer = new THREE.Mesh(paintGeometry, paintMaterial);
  paintLayer.name = 'fish-paint-layer';
  paintLayer.visible = false;
  paintLayer.renderOrder = 3;
  group.add(paintLayer);

  const ellipsoid = (
    radius: number,
    material: THREE.Material,
    x: number,
    y: number,
    z: number,
    sx: number,
    sy: number,
    sz: number,
    parent: THREE.Object3D = group,
  ) => {
    const mesh = new THREE.Mesh(geo(new THREE.SphereGeometry(radius, 24, 16)), material);
    mesh.position.set(x, y, z);
    mesh.scale.set(sx, sy, sz);
    parent.add(mesh);
    return mesh;
  };

  // Fin cap faces are orange on BOTH sides; thin navy walls form the edge.
  // ExtrudeGeometry assigns material 0 to caps and material 1 to walls.
  // One mesh per fin prevents the reversed-side navy artifact and z-fighting.
  const extrude = (shape: THREE.Shape) =>
    geo(
      new THREE.ExtrudeGeometry(shape, {
        depth: 0.045,
        bevelEnabled: true,
        bevelSegments: 2,
        bevelSize: 0.018,
        bevelThickness: 0.018,
        curveSegments: 14,
        steps: 1,
      }),
    );
  // Rounded, swept fins: broad organic lobes, not sharp triangles.
  const fanShape = (length: number, spread: number) => {
    const shape = new THREE.Shape();
    shape.moveTo(0, 0);
    shape.bezierCurveTo(
      -length * 0.28,
      spread * 0.36,
      -length * 0.65,
      spread * 0.96,
      -length * 0.91,
      spread * 0.86,
    );
    shape.bezierCurveTo(
      -length * 1.16,
      spread * 0.78,
      -length * 1.18,
      spread * 0.18,
      -length * 1.08,
      0,
    );
    shape.bezierCurveTo(
      -length * 1.18,
      -spread * 0.18,
      -length * 1.16,
      -spread * 0.78,
      -length * 0.91,
      -spread * 0.86,
    );
    shape.bezierCurveTo(-length * 0.65, -spread * 0.96, -length * 0.28, -spread * 0.36, 0, 0);
    return shape;
  };
  const makeFin = (shape: THREE.Shape, x: number, y: number, z: number) => {
    const fin = new THREE.Mesh(extrude(shape), [finColorMaterial, navy]);
    fin.position.set(x, y, z);
    group.add(fin);
    return fin;
  };
  const tail = makeFin(fanShape(0.6, 0.46), -0.99, 0, -0.022);
  const sweptFinShape = (height: number, width: number) => {
    const shape = new THREE.Shape();
    shape.moveTo(0, 0);
    shape.bezierCurveTo(
      -width * 0.08,
      height * 0.4,
      -width * 0.37,
      height * 0.86,
      -width * 0.8,
      height,
    );
    shape.quadraticCurveTo(-width * 1.05, height * 1.06, -width, height * 0.75);
    shape.bezierCurveTo(-width * 0.93, height * 0.42, -width * 0.8, height * 0.1, -width * 1.16, 0);
    shape.closePath();
    return shape;
  };
  makeFin(sweptFinShape(0.36, 0.54), -0.12, 0.82, -0.025);
  const anal = makeFin(sweptFinShape(0.25, 0.41), -0.3, -0.71, -0.025);
  anal.scale.y = -1;
  const leftFin = makeFin(fanShape(0.38, 0.29), -0.06, -0.22, 0.77);
  const rightFin = makeFin(fanShape(0.38, 0.29), -0.06, -0.22, -0.77);
  rightFin.rotation.y = Math.PI;

  const blinkParts: Array<{ mesh: THREE.Mesh; baseY: number }> = [];
  const blinkEye = (mesh: THREE.Mesh) => {
    blinkParts.push({ mesh, baseY: mesh.scale.y });
  };

  // Bright, open expression. Lift the irises and pupils so Finny looks
  // toward the viewer rather than down; keep each layer close to the face.
  for (const side of [-1, 1]) {
    const z = side * 0.305;
    blinkEye(ellipsoid(0.305, navy, 0.747, 0.265, z, 0.33, 1.1, 0.96));
    blinkEye(ellipsoid(0.287, white, 0.766, 0.272, z, 0.33, 1.09, 0.93));
    blinkEye(ellipsoid(0.195, iris, 0.8, 0.315, z + side * 0.012, 0.36, 1.05, 0.88));
    blinkEye(ellipsoid(0.135, pupil, 0.826, 0.325, z + side * 0.013, 0.35, 1.03, 0.87));
    blinkEye(ellipsoid(0.052, shine, 0.849, 0.405, z - side * 0.047, 0.32, 1, 0.72));

    // Outer end lifted for a welcoming, playful eyebrow shape.
    const brow = ellipsoid(0.059, orangeDetail, 0.754, 0.655, z, 0.62, 0.36, 2.0);
    brow.rotation.x = -side * 0.2;
  }

  // Trace the smile against the *actual deformed body surface* rather than
  // placing a tube out in front of the nose. The arc bends around the snout.
  // Front-facing body radius is approximately 0.94, with a cheek bump.
  const mouthPoints: THREE.Vector3[] = [];
  for (let i = 0; i <= 24; i++) {
    const u = i / 24;
    const z = (u - 0.5) * 0.6;
    const y = -0.13 - 0.145 * Math.sin(u * Math.PI);
    const width = 0.98;
    const normalized = Math.min(0.99, (y / (1.03 * width)) ** 2 + (z / (0.98 * width)) ** 2);
    const sphereX = Math.sqrt(1 - normalized);
    const x = sphereX * 0.91 + 0.085 * Math.exp(-Math.pow((sphereX - 0.48) / 0.38, 2));
    mouthPoints.push(new THREE.Vector3(x + 0.014, y, z));
  }
  const smileCurve = new THREE.CatmullRomCurve3(mouthPoints);
  group.add(
    new THREE.Mesh(geo(new THREE.TubeGeometry(smileCurve, 36, 0.019, 7, false)), mouthColor),
  );
  // A subtle lower-lip accent follows the smile instead of floating off the face.
  const lipPoints = mouthPoints
    .slice(5, 20)
    .map((point) => new THREE.Vector3(point.x + 0.003, point.y - 0.025, point.z));
  group.add(
    new THREE.Mesh(
      geo(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(lipPoints), 20, 0.009, 5, false)),
      tongue,
    ),
  );

  let disposed = false;
  let imageVersion = 0;
  const setPaintImage = async (image?: string) => {
    const version = ++imageVersion;
    paintLayer.visible = false;
    paintContext.clearRect(0, 0, 1024, 512);
    paintTexture.needsUpdate = true;
    if (!image) return;
    const source = await loadPaint(image);
    if (!source || disposed || version !== imageVersion) return;
    paintContext.drawImage(source, 0, 0, 1024, 512);
    paintTexture.needsUpdate = true;
    paintLayer.visible = true;
  };
  const model: FinnyModel = {
    group,
    body,
    paintCanvas,
    paintTexture,
    showPaint: () => {
      paintLayer.visible = true;
    },
    swim: ({ phase, effort }) => {
      // A small angle, so the tail never turns edge-on.
      tail.rotation.y = Math.sin(phase) * (0.1 + 0.08 * Math.min(1, effort));
    },
    mirrorPaint: 'horizontal',
    tail,
    leftFin,
    rightFin,
    setBodyColor: (color: string) => {
      if (color !== drawnColor) {
        redrawBody(color);
        bodyTexture.needsUpdate = true;
      }
      orangeDetail.color.set(color);
    },
    setFinColor: (color: string) => finColorMaterial.color.set(color),
    setPaintImage,
    dispose: () => {
      if (disposed) return;
      disposed = true;
      imageVersion++;
      geometries.forEach((item) => item.dispose());
      materials.forEach((item) => item.dispose());
      textures.forEach((item) => item.dispose());
      finnyBlinkParts.delete(model);
    },
  };
  finnyBlinkParts.set(model, blinkParts);
  return model;
}
