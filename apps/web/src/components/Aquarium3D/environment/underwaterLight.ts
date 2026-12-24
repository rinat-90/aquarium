import * as THREE from 'three';
import { CAUSTICS_GLSL } from './causticsGlsl';

/** One clock and strength for every material lit by the water surface. */
export const underwaterUniforms = {
  uCausticTime: { value: 0 },
  uCausticStrength: { value: 0.5 },
  /** 1 draws the fine texture of corals and stone, 0 skips it. */
  uSurfaceDetail: { value: 1 },
  /** How much brighter glowing plants and corals are than by day. */
  uGlow: { value: 1 },
};

export function updateUnderwaterLight(elapsed: number) {
  underwaterUniforms.uCausticTime.value = elapsed;
}

let strength = underwaterUniforms.uCausticStrength.value;
let enabled = true;

function apply() {
  underwaterUniforms.uCausticStrength.value = enabled ? strength : 0;
  underwaterUniforms.uSurfaceDetail.value = enabled ? 1 : 0;
}

export function setUnderwaterLightStrength(value: number) {
  strength = value;
  apply();
}

/** Slow devices skip the per-pixel light on fish and decorations. */
export function setUnderwaterLightEnabled(value: boolean) {
  enabled = value;
  apply();
}

/** Let surface light ripple over a built-in Three.js material. */
export function addUnderwaterLight(material: THREE.Material) {
  if (material.userData.underwaterLight) return;
  material.userData.underwaterLight = true;

  const compileMaterial = material.onBeforeCompile;
  const materialKey = material.customProgramCacheKey();

  material.onBeforeCompile = (shader, renderer) => {
    compileMaterial.call(material, shader, renderer);
    shader.uniforms.uCausticTime = underwaterUniforms.uCausticTime;
    shader.uniforms.uCausticStrength = underwaterUniforms.uCausticStrength;

    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWaterPosition;')
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
        vec4 waterPosition = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          waterPosition = instanceMatrix * waterPosition;
        #endif
        vWaterPosition = (modelMatrix * waterPosition).xyz;`,
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vWaterPosition;
        uniform float uCausticTime;
        uniform float uCausticStrength;
        ${CAUSTICS_GLSL}`,
      )
      .replace(
        '#include <opaque_fragment>',
        `#include <opaque_fragment>
        if (uCausticStrength > 0.0) {
          // Lean the pattern with height so it wraps over the body from above.
          vec2 lightPoint = vWaterPosition.xz + vec2(vWaterPosition.y * 0.55, vWaterPosition.y * 0.9);
          float nearSurface = 0.45 + 0.55 * smoothstep(-4.0, 4.0, vWaterPosition.y);
          float net = causticNet(lightPoint * 1.5, uCausticTime);
          gl_FragColor.rgb *= 1.0 + (net - 0.12) * uCausticStrength * nearSurface;
        }`,
      );
  };
  // Materials with the same settings can share one compiled program.
  material.customProgramCacheKey = () => `underwater-light ${materialKey}`;
}

export function addUnderwaterLightToObject(object: THREE.Object3D) {
  object.traverse((child) => {
    if (!(child instanceof THREE.Mesh)) return;
    const materials = Array.isArray(child.material) ? child.material : [child.material];
    for (const material of materials) {
      if (!(material instanceof THREE.ShaderMaterial)) addUnderwaterLight(material);
    }
  });
}
