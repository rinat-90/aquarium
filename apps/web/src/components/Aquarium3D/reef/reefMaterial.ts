import * as THREE from 'three';
import { addUnderwaterLight, underwaterUniforms } from '../environment/underwaterLight';

/**
 * One material for corals, plants, stone and ruins. The current moves the
 * points in the vertex shader, so swaying costs no work on the processor.
 */
export function createReefMaterial({ thin }: { thin: boolean }): THREE.MeshLambertMaterial {
  const material = new THREE.MeshLambertMaterial({
    vertexColors: true,
    // Drawing both sides costs a lot, so only thin leaves and plates do it.
    side: thin ? THREE.DoubleSide : THREE.FrontSide,
  });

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
  material.customProgramCacheKey = () => 'reef';

  return material;
}
