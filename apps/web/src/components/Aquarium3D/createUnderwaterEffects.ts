import * as THREE from 'three';
import type { AquariumBubbles } from '../../features/aquarium-customization/types';
import { BUBBLE_PRESETS } from './environment/presets';

export type UnderwaterEffects = {
  update: (deltaTime: number, elapsed: number) => void;
  setBubbles: (preset: AquariumBubbles) => void;
  /** Ice crystals that sink slowly, instead of the usual fine dust. */
  setSnow: (snow: boolean) => void;
  /** Air that a fish drags along when it drops in. */
  releaseBubble: (x: number, y: number, z: number, size: number) => void;
  destroy: () => void;
};

const SPLASH_BUBBLES = 48;
const SPLASH_SECONDS = 2.4;

const DUST_PARTICLES = 150;
const SNOW_PARTICLES = 420;

type Bubble = {
  position: THREE.Vector3;
  scale: THREE.Vector3;
  speed: number;
  drift: number;
  phase: number;
  originX: number;
  originZ: number;
  age: number;
  lifetime: number;
};

export function createUnderwaterEffects(
  scene: THREE.Scene,
  tankWidth: number,
  tankHeight: number,
  tankDepth: number,
): UnderwaterEffects {
  const bubbleGeometry = new THREE.PlaneGeometry(1, 1);

  const bubbleMaterial = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    depthTest: true,
    side: THREE.DoubleSide,

    uniforms: {},

    vertexShader: `
        varying vec2 vUv;

        void main() {
          vUv = uv;

          gl_Position =
            projectionMatrix *
            modelViewMatrix *
            instanceMatrix *
            vec4(position, 1.0);
        }
      `,

    fragmentShader: `
        varying vec2 vUv;

        void main() {
          vec2 p =
            (vUv - 0.5) * 2.0;

          float r = length(p);

          if (r > 1.0) {
            discard;
          }

          // Soft outer rim.
          float rim =
            smoothstep(0.64, 0.96, r) *
            (1.0 - smoothstep(0.96, 1.0, r));

          // Slightly stronger reflection
          // on the upper-left side.
          float angle =
            atan(p.y, p.x);

          float reflection =
            pow(
              max(
                0.0,
                cos(angle - 2.25)
              ),
              7.0
            );

          float highlight =
            rim * reflection;

          // Small white reflection.
          vec2 highlightPos =
            vec2(-0.32, 0.38);

          float spot =
            exp(
              -length(
                (p - highlightPos) *
                vec2(1.3, 1.8)
              ) * 18.0
            );

          // Faint lower reflection.
          float bottomGlow =
            exp(
              -length(
                (p - vec2(0.28, -0.55)) *
                vec2(1.0, 2.0)
              ) * 12.0
            );

          float alpha =
            rim * 0.52 +
            highlight * 0.85 +
            spot * 0.90 +
            bottomGlow * 0.25;

          alpha *=
            1.0 -
            smoothstep(0.97, 1.0, r);

          vec3 color =
            mix(
              vec3(0.30, 0.78, 1.0),
              vec3(1.0, 1.0, 1.0),
              clamp(
                highlight + spot,
                0.0,
                1.0
              )
            );

          gl_FragColor =
            vec4(
              color,
              clamp(alpha, 0.0, 0.95)
            );
        }
      `,
  });

  const bubbles: Bubble[] = [];
  const bubbleCount = BUBBLE_PRESETS.lots;
  let activeBubbleCount = BUBBLE_PRESETS.some;

  // One mesh renders all 65 bubbles.
  const bubbleMesh = new THREE.InstancedMesh(bubbleGeometry, bubbleMaterial, bubbleCount);

  bubbleMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);

  // Bubbles move around the aquarium,
  // so avoid stale bounding-volume culling.
  bubbleMesh.frustumCulled = false;
  bubbleMesh.count = activeBubbleCount;

  scene.add(bubbleMesh);

  // Reused for writing instance transforms.
  const dummy = new THREE.Object3D();

  // Streams originate near the sides,
  // where coral and sponges are located.
  const bubbleSources = [
    {
      x: -tankWidth * 0.39,
      z: 0.5,
    },
    {
      x: -tankWidth * 0.29,
      z: -1.2,
    },
    {
      x: tankWidth * 0.34,
      z: 0.2,
    },
    {
      x: tankWidth * 0.41,
      z: -1.5,
    },
  ];

  const resetBubble = (bubble: Bubble, initial = false) => {
    const source = bubbleSources[Math.floor(Math.random() * bubbleSources.length)];

    // Mostly small bubbles,
    // with occasional larger ones.
    const random = Math.random();

    const diameter =
      random < 0.7
        ? 0.055 + Math.random() * 0.065
        : random < 0.94
          ? 0.12 + Math.random() * 0.075
          : 0.2 + Math.random() * 0.06;

    bubble.scale.set(diameter, diameter * (0.94 + Math.random() * 0.12), 1);

    bubble.originX = source.x + (Math.random() - 0.5) * 0.85;

    bubble.originZ = source.z + (Math.random() - 0.5) * 0.8;

    bubble.position.set(
      bubble.originX,
      initial ? -tankHeight / 2 + Math.random() * tankHeight : -tankHeight / 2 + 0.25,
      bubble.originZ,
    );

    bubble.speed = 0.32 + Math.random() * 0.48;

    bubble.drift = 0.06 + Math.random() * 0.12;

    bubble.phase = Math.random() * Math.PI * 2;

    bubble.age = initial ? Math.random() * 10 : 0;

    bubble.lifetime = 30;
  };

  const writeBubbleMatrix = (bubble: Bubble, index: number) => {
    dummy.position.copy(bubble.position);
    dummy.scale.copy(bubble.scale);
    dummy.rotation.set(0, 0, 0);
    dummy.updateMatrix();

    bubbleMesh.setMatrixAt(index, dummy.matrix);
  };

  // Initialize bubbles and their transforms.
  for (let index = 0; index < bubbleCount; index++) {
    const bubble: Bubble = {
      position: new THREE.Vector3(),
      scale: new THREE.Vector3(1, 1, 1),
      speed: 0,
      drift: 0,
      phase: 0,
      originX: 0,
      originZ: 0,
      age: 0,
      lifetime: 30,
    };

    resetBubble(bubble, true);

    bubbles.push(bubble);

    writeBubbleMatrix(bubble, index);
  }

  bubbleMesh.instanceMatrix.needsUpdate = true;

  // Air around a fish that drops in. Drawn only while there is some.
  const splashMesh = new THREE.InstancedMesh(bubbleGeometry, bubbleMaterial, SPLASH_BUBBLES);
  splashMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  splashMesh.frustumCulled = false;
  splashMesh.visible = false;
  scene.add(splashMesh);

  const splash = Array.from({ length: SPLASH_BUBBLES }, () => ({
    position: new THREE.Vector3(),
    size: 0,
    age: Infinity,
    phase: 0,
  }));
  let nextSplash = 0;

  const releaseBubble = (x: number, y: number, z: number, size: number) => {
    const bubble = splash[nextSplash];
    nextSplash = (nextSplash + 1) % SPLASH_BUBBLES;
    bubble.position.set(x, y, z);
    bubble.size = size;
    bubble.age = 0;
    bubble.phase = Math.random() * Math.PI * 2;
    splashMesh.visible = true;
  };

  const updateSplash = (dt: number) => {
    if (!splashMesh.visible) return;
    let alive = false;
    splash.forEach((bubble, index) => {
      bubble.age += dt;
      const left = 1 - bubble.age / SPLASH_SECONDS;
      if (left > 0) {
        alive = true;
        // Larger bubbles rise faster.
        bubble.position.y += (0.7 + bubble.size * 5) * dt;
        bubble.position.x += Math.sin(bubble.age * 5 + bubble.phase) * 0.18 * dt;
      }
      dummy.position.copy(bubble.position);
      // Shrink at the end instead of vanishing.
      dummy.scale.setScalar(left > 0 ? bubble.size * Math.min(1, left * 4) : 0);
      dummy.updateMatrix();
      splashMesh.setMatrixAt(index, dummy.matrix);
    });
    splashMesh.instanceMatrix.needsUpdate = true;
    splashMesh.visible = alive;
  };

  // Tiny suspended underwater particles.
  const particleCount = SNOW_PARTICLES;

  const particlePositions = new Float32Array(particleCount * 3);

  for (let index = 0; index < particleCount; index++) {
    const offset = index * 3;

    particlePositions[offset] = (Math.random() - 0.5) * tankWidth;

    particlePositions[offset + 1] = (Math.random() - 0.5) * tankHeight;

    particlePositions[offset + 2] = (Math.random() - 0.5) * tankDepth;
  }

  const particleGeometry = new THREE.BufferGeometry();

  particleGeometry.setAttribute('position', new THREE.BufferAttribute(particlePositions, 3));

  const particleMaterial = new THREE.PointsMaterial({
    color: 0xc7f5ff,
    size: 0.018,
    transparent: true,
    opacity: 0.22,
    depthWrite: false,
  });

  // Snow sinks in the vertex shader, so it costs no work on the processor.
  const snowUniforms = { uTime: { value: 0 }, uSink: { value: 0 } };
  particleMaterial.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, snowUniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime;\nuniform float uSink;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        float pace = 0.6 + 0.4 * sin(position.x * 7.3 + position.z * 3.1);
        float tall = ${tankHeight.toFixed(1)};
        transformed.y = mod(position.y + tall * 0.5 - uTime * uSink * pace, tall) - tall * 0.5;
        transformed.x += step(0.001, uSink) * 0.22 * sin(uTime * 0.35 * pace + position.z * 5.0);`,
      )
      .replace(
        'gl_PointSize = size;',
        'gl_PointSize = size * (0.6 + 0.8 * fract(position.z * 17.3));',
      );
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `diffuseColor.a *= 1.0 - smoothstep(0.15, 0.5, length(gl_PointCoord - 0.5));
      #include <opaque_fragment>`,
    );
  };

  const setSnow = (snow: boolean) => {
    particleGeometry.setDrawRange(0, snow ? SNOW_PARTICLES : DUST_PARTICLES);
    particleMaterial.size = snow ? 0.055 : 0.018;
    particleMaterial.opacity = snow ? 0.75 : 0.22;
    snowUniforms.uSink.value = snow ? 0.16 : 0;
  };
  setSnow(false);

  const particles = new THREE.Points(particleGeometry, particleMaterial);

  scene.add(particles);

  const setBubbles = (preset: AquariumBubbles) => {
    const nextCount = BUBBLE_PRESETS[preset];
    if (nextCount === activeBubbleCount) return;

    if (nextCount > activeBubbleCount) {
      for (let index = activeBubbleCount; index < nextCount; index++) {
        resetBubble(bubbles[index], true);
        writeBubbleMatrix(bubbles[index], index);
      }
      bubbleMesh.instanceMatrix.needsUpdate = true;
    }

    activeBubbleCount = nextCount;
    bubbleMesh.count = nextCount;
  };

  const update = (deltaTime: number, elapsed: number) => {
    const dt = Math.min(deltaTime, 0.05);

    for (let index = 0; index < activeBubbleCount; index++) {
      const bubble = bubbles[index];

      bubble.age += dt;

      bubble.position.y += bubble.speed * dt;

      // Gentle sideways wobble.
      bubble.position.x = bubble.originX + Math.sin(elapsed * 1.2 + bubble.phase) * bubble.drift;

      bubble.position.z =
        bubble.originZ + Math.cos(elapsed * 0.7 + bubble.phase) * bubble.drift * 0.35;

      // Slight natural deformation.
      const wobble = 1 + Math.sin(elapsed * 3 + bubble.phase) * 0.035;

      bubble.scale.y = bubble.scale.x * wobble;

      if (bubble.position.y > tankHeight / 2 - 0.15 || bubble.age > bubble.lifetime) {
        resetBubble(bubble);
      }

      writeBubbleMatrix(bubble, index);
    }

    updateSplash(dt);

    // Upload all updated transforms once.
    if (activeBubbleCount > 0) {
      bubbleMesh.instanceMatrix.needsUpdate = true;
    }

    snowUniforms.uTime.value = elapsed;
    particles.rotation.y = Math.sin(elapsed * 0.08) * 0.02;

    particles.position.y = Math.sin(elapsed * 0.15) * 0.025;
  };

  const destroy = () => {
    scene.remove(bubbleMesh);
    scene.remove(splashMesh);
    splashMesh.dispose();
    scene.remove(particles);

    bubbleGeometry.dispose();
    bubbleMaterial.dispose();

    particleGeometry.dispose();
    particleMaterial.dispose();
  };

  return {
    update,
    setBubbles,
    setSnow,
    releaseBubble,
    destroy,
  };
}
