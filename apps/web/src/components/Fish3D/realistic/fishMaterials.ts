import * as THREE from 'three';
import { underwaterUniforms } from '../../Aquarium3D/environment/underwaterLight';

/** What moves one fish. Every part of the fish reads the same values. */
export type SwimUniforms = {
  /** Phase of the tail stroke, its strength, how far a turn curls the body, phase of the fins. */
  uSwim: { value: THREE.Vector4 };
  /** Where the nose is, the length from nose to tail, the height of the stroke, fin ripple. */
  uSpine: { value: THREE.Vector4 };
  uGaze: { value: THREE.Vector2 };
  /** How far a pufferfish has blown itself up. */
  uPuff?: { value: number };
};

type Uniforms = Record<string, { value: unknown }>;

// Phase of the tail stroke and of the fins. In a school each fish has its own.
const BEAT_GLSL = /* glsl */ `
#ifdef USE_INSTANCING
attribute vec2 aBeat;
vec2 beat() { return uSwim.xw + aBeat; }
#else
vec2 beat() { return uSwim.xw; }
#endif
`;

// The whole fish bends along one curve, so the fins stay on the body.
export const SWIM_GLSL = /* glsl */ `
float spineOffset(float s) {
  float stroke = (0.012 + 0.115 * s * s) * uSpine.z * uSwim.y * sin(beat().x - s * 3.6);
  return (stroke - uSwim.z * (s - 0.42) * (s - 0.42)) * uSpine.y;
}

float spineShare(float x) {
  return clamp((uSpine.x - x) / uSpine.y, 0.0, 1.4);
}

vec2 spineAcross(float x) {
  float s = spineShare(x);
  float slope = (spineOffset(s) - spineOffset(s + 0.02)) / (0.02 * uSpine.y);
  return normalize(vec2(-slope, 1.0));
}

vec3 bendPoint(vec3 p) {
  vec2 across = spineAcross(p.x);
  return vec3(p.x + across.x * p.z, p.y, spineOffset(spineShare(p.x)) + across.y * p.z);
}

vec3 bendNormal(vec3 n, vec3 p) {
  vec2 across = spineAcross(p.x);
  return vec3(n.x * across.y + n.z * across.x, n.y, -n.x * across.x + n.z * across.y);
}
`;

// Light from the bright surface above, mirrored by wet scales and eyes.
const SKY_GLSL = /* glsl */ `
vec3 skyMirror(vec3 n, vec3 view, float amount) {
  vec3 mirrored = reflect(-view, n);
  float edge = pow(1.0 - clamp(dot(n, view), 0.0, 1.0), 3.0);
  return vec3(0.5, 0.8, 0.9) * smoothstep(0.05, 0.95, mirrored.y) * (0.25 + edge) * amount;
}
`;

/** How an animal that is not shaped like a fish moves. Without one, the body bends like a fish. */
export type Motion = {
  key: string;
  /** Defines `bendPoint(vec3 p)` and `bendNormal(vec3 n, vec3 p)`; may declare attributes. */
  glsl: string;
};

type Part = {
  key: string;
  uniforms: Uniforms;
  vertexHead: string;
  /** Changes `transformed` before the body bends. */
  vertexMove?: string;
  fragmentHead: string;
  /** Replaces the plain color; writes `diffuseColor`. */
  color: string;
  /** Changes the `normal` used for lighting. */
  normal?: string;
  /** Changes `outgoingLight`. */
  light: string;
};

const FISH_MOTION: Motion = { key: 'fish', glsl: SWIM_GLSL };

export function addPart(
  material: THREE.Material,
  swim: SwimUniforms,
  part: Part,
  motion: Motion = FISH_MOTION,
) {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, swim, part.uniforms);
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>\nuniform vec4 uSwim;\nuniform vec4 uSpine;\n${BEAT_GLSL}\n${motion.glsl}\n${part.vertexHead}`,
      )
      .replace(
        '#include <beginnormal_vertex>',
        '#include <beginnormal_vertex>\nobjectNormal = bendNormal(objectNormal, position);',
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>\n${part.vertexMove ?? ''}\ntransformed = bendPoint(transformed);`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${SKY_GLSL}\n${part.fragmentHead}`)
      .replace('#include <map_fragment>', part.color)
      .replace('#include <normal_fragment_maps>', part.normal ?? '')
      .replace('#include <opaque_fragment>', `${part.light}\n#include <opaque_fragment>`);
  };
  // Fish of every kind share these programs; only their uniforms differ.
  material.customProgramCacheKey = () => `${motion.key}-${part.key}`;
}

export type SkinUniforms = {
  uSkin: { value: THREE.Texture };
  uAccent: { value: THREE.Color };
  uPaint: { value: THREE.Texture };
};

/** Scales, a dark back, a pale belly, and the person's own painting under the same light. */
export function createSkinMaterial(swim: SwimUniforms, uniforms: SkinUniforms, motion?: Motion) {
  const material = new THREE.MeshStandardMaterial({ roughness: 0.42, metalness: 0 });
  addPart(
    material,
    swim,
    {
      key: 'skin',
      uniforms: { ...uniforms, uSurfaceDetail: underwaterUniforms.uSurfaceDetail },
      vertexHead: /* glsl */ `
      attribute vec2 aSkin;
      varying vec2 vSkin;
      varying vec2 vPaint;`,
      vertexMove: 'vSkin = aSkin; vPaint = uv;',
      fragmentHead: /* glsl */ `
      varying vec2 vSkin;
      varying vec2 vPaint;
      uniform sampler2D uSkin;
      uniform sampler2D uPaint;
      uniform vec3 uAccent;
      uniform float uSurfaceDetail;`,
      color: /* glsl */ `
      // Red darkens, green pales, blue is the height of a scale, alpha is the accent color.
      vec4 skin = texture2D(uSkin, vSkin);
      vec4 painted = texture2D(uPaint, vPaint);
      vec3 skinColor = mix(diffuseColor.rgb, uAccent, skin.a);
      skinColor = mix(skinColor, vec3(1.0, 0.96, 0.88), skin.g) * skin.r;
      diffuseColor.rgb = mix(skinColor, painted.rgb * mix(1.0, skin.r, 0.4), painted.a);`,
      normal: /* glsl */ `
      if (uSurfaceDetail > 0.0) {
        vec2 dx = dFdx(vSkin);
        vec2 dy = dFdy(vSkin);
        vec2 rise = vec2(texture2D(uSkin, vSkin + dx).b, texture2D(uSkin, vSkin + dy).b) - skin.b;
        vec3 sx = dFdx(-vViewPosition);
        vec3 sy = dFdy(-vViewPosition);
        vec3 r1 = cross(sy, normal);
        vec3 r2 = cross(normal, sx);
        float det = dot(sx, r1);
        vec3 slope = sign(det) * (rise.x * r1 + rise.y * r2) * 0.028;
        normal = normalize(abs(det) * normal - slope);
      }`,
      light: /* glsl */ `
      outgoingLight += skyMirror(normal, normalize(vViewPosition), 0.08 + 0.2 * skin.b);`,
    },
    motion,
  );
  return material;
}

export type FinUniforms = {
  uFin: { value: THREE.Texture };
  uBody: { value: THREE.Color };
  uRootMix: { value: number };
};

/** Thin skin between rays: clearer towards the edge, and glowing when lit from behind. */
export function createFinMaterial(swim: SwimUniforms, uniforms: FinUniforms, motion?: Motion) {
  const material = new THREE.MeshStandardMaterial({
    roughness: 0.5,
    metalness: 0,
    side: THREE.DoubleSide,
    transparent: true,
    depthWrite: false,
  });
  material.forceSinglePass = true;
  addPart(
    material,
    swim,
    {
      key: 'fin',
      uniforms,
      vertexHead: /* glsl */ `
      // How freely this point waves, where a paired fin is hinged (x, z), and its side.
      attribute vec4 aFin;
      // How much body color it takes, and how black its outer edge and its two sides are.
      attribute vec3 aFinLook;
      varying vec2 vFin;
      varying vec3 vFinLook;`,
      vertexMove: /* glsl */ `
      vFin = uv;
      vFinLook = aFinLook;
      if (aFin.w != 0.0) {
        float open = aFin.w * (0.42 + 0.3 * sin(beat().y + aFin.w * 0.5));
        vec2 arm = transformed.xz - aFin.yz;
        transformed.xz = aFin.yz + vec2(arm.x * cos(open) + arm.y * sin(open),
          arm.y * cos(open) - arm.x * sin(open));
        transformed.y += sin(beat().y - 0.9) * length(arm) * 0.16;
      } else {
        float lag = beat().x - spineShare(transformed.x) * 3.6 - aFin.x * 1.5;
        transformed.z += aFin.x * aFin.x * uSpine.w *
          (sin(lag) * (0.35 + 0.65 * uSwim.y) + 0.35 * sin(beat().y * 0.7 + uv.x * 7.0));
      }`,
      fragmentHead: /* glsl */ `
      varying vec2 vFin;
      varying vec3 vFinLook;
      uniform sampler2D uFin;
      uniform vec3 uBody;
      uniform float uRootMix;`,
      color: /* glsl */ `
      // Red darkens the rays and spots, green is how solid the skin is, blue is a band of body color.
      vec4 fin = texture2D(uFin, vFin);
      float black = max(vFinLook.y * smoothstep(0.74, 0.86, vFin.y),
        vFinLook.z * smoothstep(0.36, 0.42, abs(vFin.x - 0.5)));
      diffuseColor.rgb = mix(diffuseColor.rgb, uBody,
        max(max(vFinLook.x, fin.b), uRootMix * (1.0 - smoothstep(0.0, 0.55, vFin.y)))) * fin.r;
      diffuseColor.rgb *= 1.0 - 0.94 * black;
      diffuseColor.a = min(1.0, fin.g * (1.0 + 0.4 * black));`,
      light: /* glsl */ `
      outgoingLight += diffuseColor.rgb * (1.0 - fin.g) * 0.5;`,
    },
    motion,
  );
  return material;
}

/** A dark pupil in a metallic ring, drawn per pixel so it can look around. */
export function createEyeMaterial(swim: SwimUniforms, iris: THREE.Color, motion?: Motion) {
  const material = new THREE.MeshStandardMaterial({ color: iris, roughness: 0.12, metalness: 0 });
  addPart(
    material,
    swim,
    {
      key: 'eye',
      uniforms: {},
      vertexHead: /* glsl */ `
      attribute vec3 aEye;
      varying vec3 vEye;
      uniform vec2 uGaze;`,
      vertexMove: 'vEye = aEye - vec3(uGaze, 0.0);',
      fragmentHead: 'varying vec3 vEye;',
      color: /* glsl */ `
      float ring = length(vEye.xy);
      float soft = fwidth(ring) + 0.02;
      vec3 irisColor = diffuseColor.rgb * (0.75 + 0.5 * smoothstep(0.45, 0.6, ring));
      irisColor *= 0.88 + 0.12 * sin(atan(vEye.y, vEye.x) * 26.0);
      irisColor *= 1.0 - 0.6 * smoothstep(0.05, 0.75, vEye.y);
      diffuseColor.rgb = mix(vec3(0.004, 0.006, 0.01), irisColor, smoothstep(0.5 - soft, 0.5 + soft, ring));
      diffuseColor.rgb *= 1.0 - 0.85 * smoothstep(0.84, 0.98, ring);`,
      light: /* glsl */ `
      outgoingLight += skyMirror(normal, normalize(vViewPosition), 0.9);
      // The small bright window of a wet, living eye.
      outgoingLight += vec3(0.95) * (1.0 - smoothstep(0.1, 0.16, length(vEye.xy - vec2(0.2, 0.3))));`,
    },
    motion,
  );
  return material;
}
