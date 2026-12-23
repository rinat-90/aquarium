import * as THREE from 'three';
import { detectFishOrientation } from '../../lib/image-processing/detectFishOrientation';

export type ThreeFish = {
  group: THREE.Group;
  update: (
    elapsed: number,
    intensity: number,
    direction: 'left' | 'right',
    depthVelocity?: number,
    nibbleProgress?: number,
  ) => void;
  destroy: () => void;
};

// One subdivided mesh: the tail animates without additional draw calls.
const BODY_SEGMENTS = 32;

// Share of a full turn per unit of the swimming clock, about 0.7 seconds in all.
const TURN_RATE = 0.3;
// How far the body curls into a turn, in radians from nose to tail.
const TURN_CURL = 2.1;

export async function createThreeFish(
  image: string,
  maxWidth = 1.3,
  headDirection?: 'left' | 'right' | null,
): Promise<ThreeFish> {
  const texture = await new THREE.TextureLoader().loadAsync(image);

  let orientation: 'left' | 'right' = headDirection ?? 'right';
  if (!headDirection) {
    try {
      orientation = await detectFishOrientation(image);
    } catch (error) {
      console.warn('Fish orientation detection failed:', error);
    }
  }

  texture.colorSpace = THREE.SRGBColorSpace;
  const source = texture.image as { width: number; height: number };
  const aspect = source.width / source.height;
  const width = maxWidth;
  const height = width / aspect;

  const group = new THREE.Group();
  const directionGroup = new THREE.Group();
  const body = new THREE.Group();
  group.add(directionGroup);
  directionGroup.add(body);

  const geometry = new THREE.PlaneGeometry(width, height, BODY_SEGMENTS, 1);
  const material = new THREE.MeshBasicMaterial({
    map: texture,
    transparent: true,
    alphaTest: 0.02,
    side: THREE.DoubleSide,
    // Show the drawing in the colors it was made with.
    toneMapped: false,
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(geometry, material);
  body.add(mesh);

  const positions = geometry.getAttribute('position') as THREE.BufferAttribute;
  const originalPositions = new Float32Array(positions.array as Float32Array);

  let lastElapsed: number | undefined;
  let swimPhase = Math.random() * Math.PI * 2;
  const glideOffset = Math.random() * Math.PI * 2;
  const swimRate = 0.88 + Math.random() * 0.24;
  const glideRate = 0.42 + Math.random() * 0.24;
  const bobOffset = Math.random() * Math.PI * 2;
  const swayOffset = Math.random() * Math.PI * 2;
  let smoothedEffort = 0.65;
  let smoothedDepthTurn = 0;
  // 0 faces the way the drawing does, 1 faces the other way.
  let turn: number | null = null;
  let turnSide = 1;

  const update: ThreeFish['update'] = (
    elapsed,
    intensity,
    direction,
    depthVelocity = 0,
    nibbleProgress = 0,
  ) => {
    const clampedIntensity = THREE.MathUtils.clamp(intensity, 0.35, 1.8);
    // This clock is supplied by the aquarium view and already scales with
    // swimming speed. Smooth effort in that same time domain to avoid pops.
    const delta =
      lastElapsed === undefined ? 0 : THREE.MathUtils.clamp(elapsed - lastElapsed, 0, 0.3);
    lastElapsed = elapsed;

    const glideFactor = 0.5 + 0.5 * Math.sin(elapsed * glideRate + glideOffset);
    const targetEffort = clampedIntensity * THREE.MathUtils.lerp(0.38, 1, glideFactor);
    const effortBlend = 1 - Math.exp(-3.5 * delta);
    smoothedEffort += (targetEffort - smoothedEffort) * effortBlend;
    const effectiveIntensity = smoothedEffort;

    swimPhase += delta * swimRate * (1.65 + effectiveIntensity * 1.25);
    if (swimPhase > Math.PI * 2) swimPhase %= Math.PI * 2;

    // Swim through a turn: the fish swings towards the glass with its body
    // curled, so it never collapses into a line while it is seen edge-on.
    const targetTurn = direction === orientation ? 0 : 1;
    if (turn === null) turn = targetTurn;
    if (turn === 0 || turn === 1) turnSide = Math.random() < 0.5 ? -1 : 1;
    const remainingTurn = targetTurn - turn;
    const turnStep = delta * TURN_RATE;
    turn =
      Math.abs(remainingTurn) <= turnStep ? targetTurn : turn + Math.sign(remainingTurn) * turnStep;
    const easedTurn = turn * turn * (3 - 2 * turn);
    directionGroup.rotation.y = easedTurn * Math.PI * turnSide;
    const curl =
      Math.sin(Math.PI * easedTurn) * TURN_CURL * turnSide * Math.sign(remainingTurn || 1);

    // Keep the flat drawing readable while moving through depth.
    const depthTurn = THREE.MathUtils.clamp(depthVelocity * 0.16, -0.16, 0.16);
    smoothedDepthTurn += (depthTurn - smoothedDepthTurn) * (1 - Math.exp(-4 * delta));
    body.rotation.y = smoothedDepthTurn;

    const nibbleEnvelope = Math.sin(Math.PI * THREE.MathUtils.clamp(nibbleProgress, 0, 1));
    const nibble = Math.sin(elapsed * 12) * nibbleEnvelope * 0.09;
    // The head stays mostly stable. These small motions are intentionally
    // independent of the tail phase so the whole fish doesn't wag as a unit.
    const gentleSway = Math.sin(elapsed * 0.37 + swayOffset) * 0.012;
    body.rotation.z = nibble + gentleSway;
    body.position.x = -Math.abs(nibble) * 0.12;
    body.position.y = Math.sin(elapsed * 0.48 + bobOffset) * 0.014;

    // Walk the spine from nose to tail. Bending it by angle keeps its length, so
    // each stroke shortens the visible tail the way a real one does.
    const noseSign = orientation === 'right' ? 1 : -1;
    const segment = width / BODY_SEGMENTS;
    let spineX = (noseSign * width) / 2;
    let spineZ = 0;
    for (let step = 0; step <= BODY_SEGMENTS; step += 1) {
      const along = step / BODY_SEGMENTS;
      const column = noseSign === 1 ? BODY_SEGMENTS - step : step;
      if (step > 0) {
        const stroke = Math.sin(swimPhase - along * 3.5) * Math.pow(along, 1.8);
        const angle = stroke * effectiveIntensity * 0.8 + curl * (along - 0.5);
        spineX -= noseSign * Math.cos(angle) * segment;
        spineZ += Math.sin(angle) * segment;
      }
      const lift = Math.sin(swimPhase - along * 3.5) * Math.pow(along, 2.5) * effectiveIntensity;
      for (let row = 0; row < 2; row += 1) {
        const i = row * (BODY_SEGMENTS + 1) + column;
        positions.setXYZ(i, spineX, originalPositions[i * 3 + 1] + lift * 0.02, spineZ);
      }
    }
    positions.needsUpdate = true;
    geometry.computeBoundingSphere();
  };

  const destroy = () => {
    geometry.dispose();
    material.dispose();
    texture.dispose();
    group.clear();
  };

  return { group, update, destroy };
}
