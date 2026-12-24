import * as THREE from 'three';
import { addUnderwaterLight, underwaterUniforms } from '../environment/underwaterLight';

/** Where the lid of the treasure chest turns. */
export const CHEST_HINGE = { y: 0.4, z: -0.32 };

/** What the `motion` of a crab's point means. Its x runs from 0 at the body to 1 at the end. */
export const CRAB_PART = {
  /** Plus where the leg is in its step, in radians. */
  leg: 10,
  leftClaw: 30,
  rightClaw: 31,
};

export type LidUniforms = { uLid: { value: number } };
export type WalkUniforms = { uGait: { value: number }; uWalk: { value: number } };
export type ReefMotion =
  { kind: 'lid'; uniforms: LidUniforms } | { kind: 'walk'; uniforms: WalkUniforms };

/** Turns everything whose `motion.y` is 1 around the hinge at the back of the chest. */
const LID_NORMAL = `
  float lidTurn = -uLid * step(0.5, motion.y);
  float lidCos = cos(lidTurn);
  float lidSin = sin(lidTurn);
  objectNormal.yz = vec2(
    objectNormal.y * lidCos - objectNormal.z * lidSin,
    objectNormal.y * lidSin + objectNormal.z * lidCos
  );`;
const LID_POINT = `
  vec2 fromHinge = position.yz - vec2(${CHEST_HINGE.y}, ${CHEST_HINGE.z});
  transformed.yz = vec2(${CHEST_HINGE.y}, ${CHEST_HINGE.z}) + vec2(
    fromHinge.x * lidCos - fromHinge.y * lidSin,
    fromHinge.x * lidSin + fromHinge.y * lidCos
  );`;

/** Half the length of a crab's step. */
const STEP = 0.055;
const WALK_POINT = `
  float limb = motion.x * motion.x;
  float isLeg = step(9.0, motion.y) * step(motion.y, 29.0);
  float isClaw = step(29.0, motion.y);
  // A foot on the ground moves back as fast as the crab moves on, so it stands still.
  float stride = uGait * ${(Math.PI / (2 * STEP)).toFixed(3)} + motion.y;
  float raised = max(0.0, cos(stride));
  transformed.x += isLeg * limb * uWalk * ${STEP.toFixed(3)} * sin(stride);
  transformed.y += isLeg * limb * uWalk * 0.06 * raised;
  // The body rides up and down a little, and breathes while the crab rests.
  float ride = uWalk * 0.008 * sin(stride * 2.0 - motion.y * 2.0) + 0.004 * sin(uCausticTime * 1.7);
  transformed.y += (1.0 - isLeg * motion.x) * ride;
  // At rest the claws take turns picking food from the sand.
  float turn = uCausticTime * 0.8 + (motion.y - 30.0) * 3.14159;
  float pick = pow(max(0.0, sin(turn)), 3.0) * (0.35 + 0.65 * sin(turn * 5.0) * sin(turn * 5.0));
  transformed.y += isClaw * motion.x * (uWalk * 0.03 + (1.0 - uWalk) * (pick * 0.055 - 0.018));
  transformed.z -= isClaw * motion.x * (1.0 - uWalk) * pick * 0.045;`;

/**
 * One material for corals, plants, stone and ruins. The current moves the
 * points in the vertex shader, so swaying costs no work on the processor.
 */
export function createReefMaterial({
  thin,
  motion,
}: {
  thin: boolean;
  /** For the few objects that have moving parts. */
  motion?: ReefMotion['kind'];
}): THREE.MeshLambertMaterial {
  const material = new THREE.MeshLambertMaterial({
    vertexColors: true,
    // Drawing both sides costs a lot, so only thin leaves and plates do it.
    side: thin ? THREE.DoubleSide : THREE.FrontSide,
  });

  const lid: LidUniforms = { uLid: { value: 0 } };
  const walk: WalkUniforms = { uGait: { value: 0 }, uWalk: { value: 0 } };
  if (motion) {
    material.userData.motion = {
      kind: motion,
      uniforms: motion === 'lid' ? lid : walk,
    } as ReefMotion;
  }

  addUnderwaterLight(material);
  const addLight = material.onBeforeCompile;

  material.onBeforeCompile = (shader, renderer) => {
    addLight.call(material, shader, renderer);
    shader.uniforms.uSurfaceDetail = underwaterUniforms.uSurfaceDetail;
    shader.uniforms.uGlow = underwaterUniforms.uGlow;

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        attribute vec4 motion;
        varying vec3 vReefPoint;
        varying vec2 vReefFinish;
        uniform float uCausticTime;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vReefPoint = position;
        vReefFinish = motion.zw;
        // A slow swell carries everything the same way. A quicker flutter
        // travels up each stem and differs from one stem to the next.
        float place = modelMatrix[3].x * 0.55;
        float swell = sin(uCausticTime * 0.55 + place + motion.y * 0.25);
        float flutter = sin(uCausticTime * 1.35 + motion.y + position.y * 2.2 + place);
        transformed.x += motion.x * (swell * 0.75 + flutter * 0.38);
        transformed.z += motion.x * 0.55 * cos(uCausticTime * 0.9 + motion.y * 1.7 + position.y * 1.5);
        transformed.y -= motion.x * 0.22 * swell * swell;`,
      );

    if (motion === 'lid') {
      Object.assign(shader.uniforms, lid);
      shader.vertexShader = shader.vertexShader
        .replace('attribute vec4 motion;', 'attribute vec4 motion;\nuniform float uLid;')
        .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>${LID_NORMAL}`)
        .replace('vReefFinish = motion.zw;', `vReefFinish = motion.zw;${LID_POINT}`);
    } else if (motion === 'walk') {
      Object.assign(shader.uniforms, walk);
      shader.vertexShader = shader.vertexShader
        .replace(
          'attribute vec4 motion;',
          'attribute vec4 motion;\nuniform float uGait;\nuniform float uWalk;',
        )
        // Here motion.x is a place on the limb. The current does not carry a crab.
        .replace(/transformed\.[xyz] [+-]= motion\.x[^;]*;/g, '')
        .replace('vReefFinish = motion.zw;', `vReefFinish = motion.zw;${WALK_POINT}`);
    }

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vReefPoint;
        varying vec2 vReefFinish;
        uniform float uSurfaceDetail;
        uniform float uGlow;`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
        float reefShade = 1.0;
        if (uSurfaceDetail > 0.0 && vReefFinish.y != 0.0) {
          vec4 texel;
          if (vReefFinish.y > 0.0) {
            // Coral: rows of small polyps.
            texel = reefBumps(vReefPoint * 78.0);
          } else {
            // Stone: large uneven dents with finer pits inside them.
            texel = reefBumps(vReefPoint * 21.0);
            texel += 0.75 * reefBumps(vReefPoint.yzx * 53.0).zxyw;
          }
          float strength = abs(vReefFinish.y);
          normal = normalize(normal - toView(texel.xyz) * 0.24 * strength);
          reefShade = 1.0 + 0.14 * strength * texel.w;
        }`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        // The tank light is bright and blue. Darker, warmer surfaces keep their color in it.
        diffuseColor.rgb *= vec3(0.86, 0.75, 0.68) * reefShade;
        totalEmissiveRadiance += vColor.rgb * vReefFinish.x * uGlow;`,
      )
      .replace(
        'void main() {',
        `
        vec3 toView(vec3 v) { return (viewMatrix * vec4(v, 0.0)).xyz; }
        // Slope in xyz and height in w of an uneven pattern of bumps.
        vec4 reefBumps(vec3 q) {
          q += 1.3 * sin(q.zxy * 0.37 + 1.0);
          vec3 s = sin(q);
          vec3 c = cos(q);
          return vec4(
            c.x * (s.y + s.z), c.y * (s.x + s.z), c.z * (s.x + s.y),
            s.x * s.y + s.y * s.z + s.z * s.x
          );
        }
        void main() {`,
      );
  };
  material.customProgramCacheKey = () => `reef ${motion ?? ''}`;

  return material;
}
