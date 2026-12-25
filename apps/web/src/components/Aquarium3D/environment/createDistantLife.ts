import * as THREE from 'three';
import type { AquariumCustomization } from '../../../features/aquarium-customization/types';
import { createRandom } from '../reef/meshBuilder';
import { DISTANT_ANIMALS } from './distantAnimals';
import {
  THEME_DISTANT_LIFE,
  type DistantGroup,
  type Drifting,
  type Passing,
  type Range,
} from './distantLife';

/** Where an animal is, where it looks, and how it moves. All of it is reused every frame. */
export type DistantPose = {
  position: THREE.Vector3;
  ahead: THREE.Vector3;
  lean: number;
  phase: number;
  strength: number;
};

/** What is on screen at the distance of a group. */
export type Water = { halfWidth: number; yAt: (screenY: number) => number };

export function getWater(camera: THREE.PerspectiveCamera, z: number): Water {
  camera.updateMatrixWorld();
  const point = new THREE.Vector3();
  const reach = camera.position.z - z;
  return {
    halfWidth: Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * reach * camera.aspect,
    yAt(screenY) {
      point
        .set(0, 1 - screenY * 2, 0.5)
        .unproject(camera)
        .sub(camera.position);
      return camera.position.y - (point.y * reach) / point.z;
    },
  };
}

/**
 * Everything here follows from the time alone, without a memory of the last frame.
 * So all screens that share the time show the same whale at the same place.
 */
type Way = {
  /** False while nobody of the group is on the screen. */
  isHere: (time: number) => boolean;
  pose: (member: number, time: number, water: Water, target: DistantPose) => void;
};

const TURN = Math.PI * 2;
const middleOf = ([min, max]: Range) => (min + max) / 2;

export function createPassingWay(group: Passing): Way {
  const { members, crossing, away, weave } = group;
  const largest = Math.max(...members.map(({ size }) => size));
  const longest = Math.max(...members.map(({ behind }) => behind));
  const period = crossing + away[1];

  /** What is different every time they come by. */
  const passage = { number: -1, direction: 1, wait: 0, height: 0, z: 0, shift: 0 };
  const find = (time: number) => {
    const total = time + group.start * crossing;
    const number = Math.floor(total / period);
    if (number !== passage.number) {
      const random = createRandom(number * 7 + 3);
      passage.number = number;
      passage.direction = number % 2 === 0 ? 1 : -1;
      // The first time they are there when the aquarium opens.
      passage.wait = number === 0 ? 0 : random.between(0, away[1] - away[0]);
      passage.height = random.between(...group.height);
      passage.z = random.between(...group.z);
      passage.shift = random() * TURN;
    }
    return total - number * period - passage.wait;
  };

  const next = new THREE.Vector3();
  const place = (along: number, member: number, water: Water, target: THREE.Vector3) => {
    const { behind, up, beyond } = members[member];
    const { direction, height, z, shift } = passage;
    const at = along - behind;
    // Everyone rises and sinks at the same place, so the group streams along one line.
    return target.set(
      at * direction,
      water.yAt(height) + up + weave.height * Math.sin((at / weave.length) * TURN + shift),
      z - beyond + 1.2 * Math.sin(at * 0.07 + shift * 2),
    );
  };

  return {
    isHere(time) {
      const seconds = find(time);
      return seconds >= 0 && seconds <= crossing;
    },
    pose(member, time, water, target) {
      // A narrow screen takes as long to cross as a wide one.
      const share = find(time) / crossing;
      const margin = largest * 0.6;
      const along = -water.halfWidth - margin + share * (2 * (water.halfWidth + margin) + longest);
      place(along, member, water, target.position);
      target.ahead
        .copy(place(along + 0.4, member, water, next))
        .sub(target.position)
        .normalize();
      const own = member * 2.4;
      // Toward the glass on both ways across the screen.
      target.lean = ((group.lean ?? 0) + 0.12 * Math.sin(time * 0.31 + own)) * passage.direction;
      target.phase = time * DISTANT_ANIMALS[group.animal].beat * (1 + 0.06 * member) + own;
      // A few strong beats, then it glides.
      target.strength = 0.65 + 0.35 * Math.sin(time * 0.37 + own);
    },
  };
}

export function createDriftingWay(group: Drifting): Way {
  const z = middleOf(group.z);
  return {
    isHere: () => true,
    pose(member, time, water, target) {
      const { x, y, beyond } = group.members[member];
      const own = member * 1.9;
      const sway = Math.sin(time * 0.11 + own);
      target.position.set(
        x * water.halfWidth + 0.9 * sway,
        water.yAt(y) + 0.8 * Math.sin(time * 0.17 + own * 1.7),
        z - beyond,
      );
      // It turns around itself and leans a little to where it drifts.
      const heading = time * 0.05 + own;
      target.ahead
        .set(Math.cos(heading), 0.16 * Math.cos(time * 0.11 + own), Math.sin(heading))
        .normalize();
      target.lean = 0.14 * sway;
      target.phase = time * DISTANT_ANIMALS[group.animal].beat * (1 + 0.05 * member) + own;
      target.strength = 1;
    },
  };
}

export type DistantWater = {
  depths: THREE.Color;
  surface: THREE.Color;
  hazeRange: { near: number; far: number };
  brightness: number;
};

function createGroup(
  group: DistantGroup,
  camera: THREE.PerspectiveCamera,
  shared: Record<string, THREE.IUniform>,
) {
  const animal = DISTANT_ANIMALS[group.animal];
  const model = animal.build();
  const count = group.members.length;
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.setIndex(model.index);
  for (const [name, attribute] of Object.entries(model.attributes)) {
    geometry.setAttribute(name, attribute);
  }
  const instanced = (size: number) => {
    const attribute = new THREE.InstancedBufferAttribute(new Float32Array(count * size), size);
    attribute.setUsage(THREE.DynamicDrawUsage);
    return attribute;
  };
  const places = instanced(4);
  const directions = instanced(4);
  const beats = instanced(2);
  geometry.setAttribute('aPlace', places);
  geometry.setAttribute('aDirection', directions);
  geometry.setAttribute('aBeat', beats);
  geometry.instanceCount = count;

  const material = new THREE.ShaderMaterial({
    uniforms: { ...shared, uClear: { value: group.clear }, uGlow: { value: animal.glow ?? 0 } },
    side: THREE.DoubleSide,
    toneMapped: false,
    vertexShader: `
      // Position and size, direction and lean, phase and strength of the beat.
      attribute vec4 aPlace;
      attribute vec4 aDirection;
      attribute vec2 aBeat;
      attribute vec3 aColor;
      attribute float aFlap;
      varying vec3 vBody;
      varying vec3 vColor;
      varying vec3 vNormal;
      varying vec3 vWorld;
      varying float vFlap;
      varying float vDistance;
      varying float vHeight;

      void main() {
        vBody = position;
        vColor = aColor;
        vFlap = aFlap;
        vec3 body = position;
        vec3 turned = normal;
        ${animal.motion}

        vec3 ahead = aDirection.xyz;
        vec3 aside = normalize(vec3(-ahead.z, 0.0, ahead.x));
        vec3 above = cross(aside, ahead);
        float c = cos(aDirection.w);
        float s = sin(aDirection.w);
        mat3 pose = mat3(ahead, above * c + aside * s, aside * c - above * s);
        vWorld = aPlace.xyz + pose * body * aPlace.w;
        vNormal = pose * turned;
        vec4 seen = viewMatrix * vec4(vWorld, 1.0);
        vDistance = -seen.z;
        gl_Position = projectionMatrix * seen;
        vHeight = gl_Position.y / gl_Position.w * 0.5 + 0.5;
      }
    `,
    fragmentShader: `
      varying vec3 vBody;
      varying vec3 vColor;
      varying vec3 vNormal;
      varying vec3 vWorld;
      varying float vFlap;
      varying float vDistance;
      varying float vHeight;
      uniform vec3 uDepths;
      uniform vec3 uSurface;
      uniform vec2 uHazeRange;
      uniform float uBrightness;
      uniform float uTime;
      uniform float uClear;
      uniform float uGlow;

      void main() {
        vec3 color = vColor;
        // How much water shines through it.
        float through = 0.0;
        ${animal.skin ?? ''}

        // Daylight from above, and the soft net of the waves on its back.
        float up = normalize(vNormal).y;
        float net = sin(vWorld.x * 2.3 + uTime * 0.7 + 1.6 * sin(vWorld.z * 1.9 + uTime * 0.4))
          * sin(vWorld.x * 1.1 - vWorld.z * 2.6 - uTime * 0.5);
        float light = 0.9 + 0.34 * up + 0.55 * max(up, 0.0) * net;
        color *= mix(light, 1.0, uGlow) * uBrightness;

        float haze = clamp((vDistance - uHazeRange.x) / (uHazeRange.y - uHazeRange.x), 0.0, 1.0);
        haze = max(haze - uClear, through);
        // The same water as behind it, which is brighter near the surface.
        vec3 water = mix(uDepths, uSurface, smoothstep(0.05, 0.9, vHeight));
        gl_FragColor = vec4(mix(color, water, haze), 1.0);
      }
    `,
  });

  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = `aquarium-distant-${group.animal}`;
  mesh.frustumCulled = false;
  mesh.raycast = () => {};

  const depth = middleOf(group.z);
  let water = getWater(camera, depth);
  const way = group.way === 'pass' ? createPassingWay(group) : createDriftingWay(group);
  const pose: DistantPose = {
    position: new THREE.Vector3(),
    ahead: new THREE.Vector3(),
    lean: 0,
    phase: 0,
    strength: 1,
  };

  const update = (time: number) => {
    // An empty sea costs nothing.
    mesh.visible = way.isHere(time);
    if (!mesh.visible) return;
    for (let member = 0; member < count; member += 1) {
      way.pose(member, time, water, pose);
      const { position, ahead } = pose;
      places.setXYZW(member, position.x, position.y, position.z, group.members[member].size);
      directions.setXYZW(member, ahead.x, ahead.y, ahead.z, pose.lean);
      beats.setXY(member, pose.phase % (TURN * 20), pose.strength);
    }
    places.needsUpdate = true;
    directions.needsUpdate = true;
    beats.needsUpdate = true;
  };
  return {
    mesh,
    update,
    resize(next: THREE.PerspectiveCamera) {
      water = getWater(next, depth);
    },
    destroy() {
      geometry.dispose();
      model.dispose();
      material.dispose();
    },
  };
}

/**
 * Whales and other large animals that swim by far behind the tank, in the themes
 * that have them. They are scenery: nobody can touch them, and every fish of the
 * aquarium swims in front of them.
 */
export function createDistantLife(scene: THREE.Scene) {
  const uniforms = {
    uDepths: { value: new THREE.Color() },
    uSurface: { value: new THREE.Color() },
    uHazeRange: { value: new THREE.Vector2(10, 40) },
    uBrightness: { value: 1 },
    uTime: { value: 0 },
  };
  let shown: readonly DistantGroup[] | undefined;
  let groups: ReturnType<typeof createGroup>[] = [];

  const clear = () => {
    for (const group of groups) {
      scene.remove(group.mesh);
      group.destroy();
    }
    groups = [];
  };

  return {
    show(appearance: AquariumCustomization, camera: THREE.PerspectiveCamera, water: DistantWater) {
      uniforms.uDepths.value.copy(water.depths);
      uniforms.uSurface.value.copy(water.surface);
      uniforms.uHazeRange.value.set(water.hazeRange.near, water.hazeRange.far);
      uniforms.uBrightness.value = water.brightness;

      const life = THEME_DISTANT_LIFE[appearance.themeId ?? ''];
      if (life === shown) return;
      shown = life;
      clear();
      groups = (life ?? []).map((group) => createGroup(group, camera, uniforms));
      for (const { mesh } of groups) scene.add(mesh);
    },

    resize(camera: THREE.PerspectiveCamera) {
      for (const group of groups) group.resize(camera);
    },

    update(time: number) {
      // Small enough for the graphics chip, and the waves go on where they were.
      uniforms.uTime.value = time % (TURN * 10);
      for (const group of groups) group.update(time);
    },

    destroy: clear,
  };
}
