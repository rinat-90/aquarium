import * as THREE from 'three';

/** The eyes hold still, then glance somewhere else. Writes where they look into `gaze`. */
export function createGlance(gaze: THREE.Vector2) {
  const start = Math.random() * 100;
  const target = (index: number) => Math.sin(index * 78.23) * 0.16;
  return (finPhase: number) => {
    const glance = finPhase * 0.09 + start;
    const step = Math.floor(glance);
    const move = THREE.MathUtils.smoothstep(glance - step, 0, 0.06);
    const x = THREE.MathUtils.lerp(target(step), target(step + 1), move);
    const y = THREE.MathUtils.lerp(target(step + 0.5), target(step + 1.5), move);
    gaze.set(x, y * 0.6);
  };
}
