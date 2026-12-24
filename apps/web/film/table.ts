import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

import { COLORS, createCrayonDrawing, PAPER, type CrayonColor } from './crayonDrawing';
import type { PhoneScreen } from './phoneScreen';
import { between, ease, makeCanvas, toTexture, woodTexture } from './textures';

/** One unit is 10 centimeters. */
const MM = 0.01;
const PHONE = { width: 0.76, height: 1.62, depth: 0.075 };
export const SCREEN = { width: 0.71, height: 1.57 };

const CRAYON_REST: Record<CrayonColor, { x: number; z: number; turn: number }> = {
  navy: { x: 1.98, z: 0.5, turn: 0.5 },
  orange: { x: 1.86, z: -0.35, turn: -0.35 },
  pink: { x: -1.95, z: -0.72, turn: 2.2 },
  blue: { x: -1.98, z: 0.62, turn: 1.15 },
  red: { x: 2.12, z: -0.95, turn: 0.9 },
  green: { x: -2.12, z: 0.05, turn: 1.9 },
};

function crayonLabel(color: string) {
  const { canvas, context } = makeCanvas(256, 512);
  context.fillStyle = color;
  context.fillRect(0, 0, 256, 512);
  context.fillStyle = 'rgba(255,255,255,0.16)';
  context.fillRect(0, 60, 256, 392);
  context.fillStyle = 'rgba(20,16,30,0.78)';
  for (const y of [72, 92, 418, 438]) context.fillRect(0, y, 256, 9);
  return toTexture(canvas);
}

/** Its tip is at the origin and its body points up. */
function createCrayon(color: string) {
  const group = new THREE.Group();
  const wax = new THREE.MeshPhysicalMaterial({ color, roughness: 0.55, sheen: 0.3 });
  const paper = new THREE.MeshStandardMaterial({ map: crayonLabel(color), roughness: 0.85 });
  const add = (geometry: THREE.BufferGeometry, material: THREE.Material, y: number) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.y = y;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
  };
  add(new THREE.CylinderGeometry(0.047, 0.016, 0.13, 32), wax, 0.065);
  add(new THREE.CylinderGeometry(0.05, 0.05, 0.05, 32), wax, 0.15);
  add(new THREE.CylinderGeometry(0.055, 0.055, 0.66, 32), paper, 0.5);
  add(new THREE.CylinderGeometry(0.047, 0.05, 0.05, 32), wax, 0.85);
  return group;
}

function createPhone(screen: THREE.Texture) {
  const phone = new THREE.Group();
  const body = new THREE.Mesh(
    new RoundedBoxGeometry(PHONE.width, PHONE.depth, PHONE.height, 8, 0.036),
    new THREE.MeshPhysicalMaterial({ color: 0x15191c, metalness: 0.85, roughness: 0.32 }),
  );
  phone.add(body);

  const { width: w, height: h } = SCREEN;
  const r = 0.085;
  const outline = new THREE.Shape();
  outline.moveTo(-w / 2 + r, -h / 2);
  outline.lineTo(w / 2 - r, -h / 2).quadraticCurveTo(w / 2, -h / 2, w / 2, -h / 2 + r);
  outline.lineTo(w / 2, h / 2 - r).quadraticCurveTo(w / 2, h / 2, w / 2 - r, h / 2);
  outline.lineTo(-w / 2 + r, h / 2).quadraticCurveTo(-w / 2, h / 2, -w / 2, h / 2 - r);
  outline.lineTo(-w / 2, -h / 2 + r).quadraticCurveTo(-w / 2, -h / 2, -w / 2 + r, -h / 2);
  const glass = new THREE.ShapeGeometry(outline, 24);
  const uv = glass.getAttribute('uv');
  for (let i = 0; i < uv.count; i += 1) uv.setXY(i, uv.getX(i) / w + 0.5, uv.getY(i) / h + 0.5);
  const lit = new THREE.Mesh(
    glass,
    new THREE.MeshBasicMaterial({ map: screen, toneMapped: false }),
  );
  lit.rotation.x = -Math.PI / 2;
  lit.position.y = PHONE.depth / 2 + 0.001;
  phone.add(lit);
  return phone;
}

/** Held this high, a phone leaves only a soft shadow. */
function createSoftShadow() {
  const { canvas, context } = makeCanvas(256, 512);
  context.filter = 'blur(34px)';
  context.fillStyle = 'rgba(38,20,8,0.5)';
  context.fillRect(64, 72, 128, 368);
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(1.9, 3.8),
    new THREE.MeshBasicMaterial({ map: toTexture(canvas), transparent: true, depthWrite: false }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.013;
  return shadow;
}

/** A sheet of paper, crayons and a phone on a wooden table. */
export function createTable(renderer: THREE.WebGLRenderer, environment: THREE.Texture) {
  const scene = new THREE.Scene();
  scene.environment = environment;
  scene.environmentIntensity = 0.5;

  const sun = new THREE.DirectionalLight(0xfff1de, 2.35);
  sun.position.set(-2.6, 6, -2.2);
  sun.castShadow = true;
  sun.shadow.mapSize.set(4096, 4096);
  sun.shadow.radius = 9;
  sun.shadow.blurSamples = 25;
  sun.shadow.bias = -0.0004;
  Object.assign(sun.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4, near: 1, far: 14 });
  scene.add(sun);

  const wood = woodTexture([196, 142, 88], [122, 76, 40]);
  wood.wrapS = wood.wrapT = THREE.RepeatWrapping;
  const top = new THREE.Mesh(
    new THREE.PlaneGeometry(9, 9),
    new THREE.MeshStandardMaterial({ map: wood, roughness: 0.62 }),
  );
  top.rotation.x = -Math.PI / 2;
  top.receiveShadow = true;
  scene.add(top);

  const drawing = createCrayonDrawing();
  const page = toTexture(drawing.canvas);
  const sheet = new THREE.Group();
  sheet.rotation.y = 0.05;
  const paper = new THREE.Mesh(
    new THREE.BoxGeometry(PAPER.width * MM, 0.008, PAPER.height * MM),
    [0, 1, 2, 3, 4, 5].map(
      (side) =>
        new THREE.MeshStandardMaterial(
          side === 2 ? { map: page, roughness: 0.92 } : { color: 0xf4f1e8, roughness: 0.92 },
        ),
    ),
  );
  paper.position.y = 0.006;
  paper.castShadow = true;
  paper.receiveShadow = true;
  sheet.add(paper);
  scene.add(sheet);

  const writing = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.62, 0, -0.72));
  const up = new THREE.Vector3(0, 1, 0);
  const crayons = (Object.keys(COLORS) as CrayonColor[]).map((color) => {
    const crayon = createCrayon(COLORS[color]);
    const rest = CRAYON_REST[color];
    scene.add(crayon);
    const direction = new THREE.Vector3(Math.cos(rest.turn), 0.001, Math.sin(rest.turn));
    return {
      color,
      crayon,
      /** 0 on the table, 1 on the paper. */
      held: 0,
      place: new THREE.Vector3(rest.x, 0.056, rest.z).addScaledVector(direction, -0.42),
      turn: new THREE.Quaternion().setFromUnitVectors(up, direction.normalize()),
    };
  });

  const tip = new THREE.Vector3();
  function moveCrayons(progress: number, deltaTime: number) {
    const now = drawing.drawUntil(progress);
    page.needsUpdate = true;
    const isDrawing = progress > 0 && progress < 1;
    tip.set((now.x - PAPER.width / 2) * MM, 0.012, (now.y - PAPER.height / 2) * MM);
    tip.applyEuler(sheet.rotation);
    if (!now.down) tip.y += 0.12;
    for (const item of crayons) {
      const wanted = isDrawing && item.color === now.color ? 1 : 0;
      const step = deltaTime / 0.3;
      item.held =
        progress < 0.02 && wanted
          ? 1
          : THREE.MathUtils.clamp(item.held + Math.sign(wanted - item.held) * step, 0, 1);
      const t = ease(item.held);
      item.crayon.position.lerpVectors(item.place, tip, t);
      item.crayon.position.y += Math.sin(t * Math.PI) * 0.35;
      item.crayon.quaternion.slerpQuaternions(item.turn, writing, t);
    }
  }

  const screenTexture = { current: null as THREE.CanvasTexture | null };
  let phone: THREE.Group | null = null;
  const shadow = createSoftShadow();
  shadow.visible = false;
  scene.add(shadow);

  const camera = new THREE.PerspectiveCamera(35, 16 / 9, 0.1, 40);
  const phoneCamera = new THREE.PerspectiveCamera(53, 9 / 16, 0.1, 40);

  function placePhone(time: number) {
    if (!phone) return;
    // Comes in from below, holds still for the photo, as a hand does.
    const t = between(time, 0.1, 1.35);
    const sway = 1 - between(time, 1.6, 2.1) * 0.75;
    phone.position.set(
      0.09 + Math.sin(time * 1.7) * 0.012 * sway,
      THREE.MathUtils.lerp(1.7, 2.35, t),
      THREE.MathUtils.lerp(2.6, 0.55, t) + Math.cos(time * 1.3) * 0.012 * sway,
    );
    shadow.position.x = phone.position.x + 0.42;
    shadow.position.z = phone.position.z + 0.3;
    phone.rotation.set(
      THREE.MathUtils.lerp(0.75, 0.16, t) + Math.sin(time * 1.1) * 0.01 * sway,
      Math.sin(time * 0.9) * 0.012 * sway,
      THREE.MathUtils.lerp(-0.25, 0, t),
    );
  }

  return {
    scene,
    camera,
    page: drawing.canvas,

    usePhone(screen: PhoneScreen) {
      screenTexture.current = toTexture(screen.canvas);
      phone = createPhone(screenTexture.current);
      phone.visible = false;
      scene.add(phone);
    },

    /** The crayons draw the fish. */
    draw(time: number, duration: number, deltaTime: number) {
      if (phone) phone.visible = false;
      moveCrayons(0.045 + 0.955 * Math.min(1, time / (duration - 0.75)), deltaTime);
      const t = ease(time / duration);
      camera.position.set(
        THREE.MathUtils.lerp(-0.1, 0, t),
        THREE.MathUtils.lerp(3.55, 4.05, t),
        THREE.MathUtils.lerp(1.9, 1.25, t),
      );
      camera.lookAt(0, 0, 0.06);
    },

    /** What the camera of the phone sees, drawn on the renderer's canvas. */
    renderPhoneView(time: number) {
      placePhone(time);
      if (phone) phone.visible = false;
      phoneCamera.position.set(
        (phone?.position.x ?? 0) - 0.12,
        4.35,
        (phone?.position.z ?? 0) - 0.64,
      );
      phoneCamera.up.set(0, 0, -1);
      phoneCamera.lookAt(phoneCamera.position.x + 0.02, 0, phoneCamera.position.z);
      phoneCamera.rotateZ(0.05);
      shadow.visible = false;
      renderer.render(scene, phoneCamera);
      if (phone) phone.visible = true;
      shadow.visible = true;
    },
    phoneCamera,

    /** The phone comes in and takes the photo. */
    scan(time: number, duration: number) {
      moveCrayons(1, 1);
      placePhone(time);
      if (phone) phone.visible = true;
      shadow.visible = true;
      if (screenTexture.current) screenTexture.current.needsUpdate = true;
      const t = ease(time / duration);
      camera.position.set(
        0,
        THREE.MathUtils.lerp(4.35, 4.02, t),
        THREE.MathUtils.lerp(1.25, 1.05, t),
      );
      camera.lookAt(0.02, 0, THREE.MathUtils.lerp(0.06, 0.04, t));
    },
  };
}
