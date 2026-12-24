import * as THREE from 'three';
import { bumps, type MeshBuilder } from './meshBuilder';
import { addSlab } from './masonry';
import { addRoundWindow } from './roundWindow';
import { addSculpture, ball, blend, box, limb, type Distance } from './sculpture';
import { addBoulder, stoneColor } from './stone';

const VERDIGRIS = new THREE.Color('#5f9c88');
const RUST = new THREE.Color('#a4562a');

/** A robed woman of stone with a water jar, on a plinth. */
export function buildStatue(mesh: MeshBuilder, color: THREE.Color, seed: number) {
  addSlab(mesh, color, {
    center: new THREE.Vector3(0, 0, 0),
    half: new THREE.Vector3(0.36, 0.08, 0.31),
    seed,
  });
  addSlab(mesh, color, {
    center: new THREE.Vector3(0, 0.2, 0),
    half: new THREE.Vector3(0.29, 0.13, 0.24),
    seed: seed + 1,
    moss: 0.6,
  });
  addSlab(mesh, color, {
    center: new THREE.Vector3(0, 0.36, 0),
    half: new THREE.Vector3(0.325, 0.04, 0.275),
    seed: seed + 2,
  });

  const foot = 0.39;
  const figure: Distance = (x, height, z) => {
    const y = height - foot;
    const angle = Math.atan2(z, x);

    // The robe falls in folds that get deeper toward the floor.
    const down = Math.max(0, Math.min(1, 1 - y / 0.95));
    const fold =
      Math.sin(angle * 11 + Math.sin(y * 5) * 0.7) * 0.6 + Math.sin(angle * 19 + y * 3 + 1) * 0.4;
    const flare = 0.135 + down * 0.055 + down ** 6 * 0.035;
    const robeRound = Math.sqrt(x * x + (z * 1.28) ** 2) - flare - fold * (0.006 + 0.016 * down);
    let body = Math.max(robeRound * 0.8, y - 0.95, -y);
    // One knee is bent and shows through the cloth.
    body = blend(body, limb(x, y, z, [0.07, 0.85, 0.03], [0.09, 0.46, 0.115], 0.085, 0.07), 0.09);
    body = blend(body, limb(x, y, z, [0.09, 0.46, 0.115], [0.1, 0.06, 0.08], 0.066, 0.05), 0.07);

    // Waist, chest and shoulders, with cloth drawn across to one side.
    const drape = Math.sin((x * 0.8 + y) * 46 + Math.sin(x * 9) * 1.4) * 0.0055;
    let torso = ball(x, y, z, 0, 0.98, 0, 0.128, 0.17, 0.098);
    torso = blend(torso, ball(x, y, z, 0, 1.2, 0.005, 0.15, 0.165, 0.105), 0.1);
    torso = blend(torso, ball(x, y, z, 0.062, 1.2, 0.075, 0.062), 0.05);
    torso = blend(torso, ball(x, y, z, -0.062, 1.2, 0.075, 0.062), 0.05);
    torso = blend(torso, limb(x, y, z, [-0.15, 1.31, -0.01], [0.15, 1.31, -0.01], 0.055), 0.08);
    body = blend(body, torso - drape, 0.06);
    // A girdle.
    const girdle = Math.hypot(Math.sqrt(x * x + (z * 1.25) ** 2) - 0.132, y - 1.035) - 0.017;
    body = blend(body, girdle, 0.012);
    // The end of the mantle hangs from the shoulder at the back and side.
    const mantle = box(x, y, z, [0.0, 0.93, -0.115], [0.17, 0.42, 0.028], 0.025);
    body = blend(body, mantle + Math.sin(x * 58 + y * 4) * 0.009, 0.05);

    // Neck and head, turned a little to the side.
    body = blend(body, limb(x, y, z, [0, 1.32, -0.005], [0.004, 1.47, 0.008], 0.052, 0.044), 0.05);
    const turnedX = x * 0.94 - z * 0.34;
    const turnedZ = z * 0.94 + x * 0.34;
    let head = ball(turnedX, y, turnedZ, 0, 1.565, 0.014, 0.073, 0.098, 0.084);
    head = blend(head, ball(turnedX, y, turnedZ, 0, 1.51, 0.048, 0.042, 0.04, 0.042), 0.04);
    head = blend(
      head,
      limb(turnedX, y, turnedZ, [0, 1.588, 0.09], [0, 1.548, 0.107], 0.009, 0.014),
      0.014,
    );
    for (const side of [-1, 1]) {
      head = -blend(
        -head,
        ball(turnedX, y, turnedZ, side * 0.031, 1.577, 0.1, 0.019, 0.012, 0.016),
        0.016,
      );
    }
    head = blend(head, ball(turnedX, y, turnedZ, 0, 1.517, 0.092, 0.02, 0.009, 0.01), 0.008);
    // Waves of hair, drawn back into a knot.
    const wave = Math.sin(turnedZ * 95 + Math.abs(turnedX) * 60) * 0.005;
    const hair = Math.max(
      ball(turnedX, y, turnedZ, 0, 1.59, -0.012, 0.086, 0.094, 0.092) + wave,
      turnedZ - 0.052 - (y - 1.6) * 0.25,
    );
    head = blend(head, hair, 0.012);
    head = blend(head, ball(turnedX, y, turnedZ, 0, 1.6, -0.115, 0.052) + wave, 0.03);
    body = blend(body, head, 0.025);

    // One arm holds the cloth, the other holds a jar on the hip.
    let arm = limb(x, y, z, [-0.175, 1.3, -0.01], [-0.222, 1.05, -0.02], 0.049, 0.04);
    arm = blend(arm, limb(x, y, z, [-0.222, 1.05, -0.02], [-0.19, 0.83, 0.07], 0.039, 0.027), 0.03);
    arm = blend(arm, ball(x, y, z, -0.183, 0.795, 0.083, 0.029, 0.042, 0.026), 0.02);
    let other = limb(x, y, z, [0.175, 1.3, -0.01], [0.285, 1.09, -0.03], 0.049, 0.041);
    other = blend(
      other,
      limb(x, y, z, [0.285, 1.09, -0.03], [0.285, 0.98, 0.15], 0.039, 0.028),
      0.03,
    );
    other = blend(other, ball(x, y, z, 0.27, 0.972, 0.175, 0.034, 0.024, 0.03), 0.02);
    let jar = ball(x, y, z, 0.225, 0.985, 0.075, 0.098, 0.125, 0.098);
    jar = blend(jar, limb(x, y, z, [0.225, 1.09, 0.075], [0.228, 1.17, 0.078], 0.034, 0.036), 0.03);
    jar = Math.min(jar, Math.hypot(Math.hypot(x - 0.228, z - 0.078) - 0.043, y - 1.18) - 0.011);
    body = Math.min(blend(body, arm, 0.03), blend(other, jar, 0.006));

    // Centuries in the sea have eaten the surface.
    return body + bumps(x * 16 + seed, y * 16, z * 16) * 0.0035;
  };

  addSculpture(mesh, {
    min: [-0.36, foot - 0.03, -0.3],
    max: [0.42, foot + 1.75, 0.3],
    cell: 0.0195,
    distance: figure,
    finish: (point, normal) => {
      // Folds stay dark. A second look at the shape a little farther out finds them.
      const open = figure(
        point.x + normal.x * 0.04,
        point.y + normal.y * 0.04,
        point.z + normal.z * 0.04,
      );
      const depth = THREE.MathUtils.clamp(open / 0.04, 0, 1);
      const light = (0.42 + 0.5 * depth) * (0.86 + 0.24 * normal.y);
      return { color: stoneColor(color, point, light, 0.45), grain: -0.25 };
    },
  });
}

/** An old diving suit of bronze and canvas, standing on a rock. */
export function buildDiver(mesh: MeshBuilder, color: THREE.Color, seed: number) {
  const rock = new THREE.Color('#7d776c');
  for (const [x, y, z, size] of [
    [0, 0.05, 0, 0.42],
    [-0.36, 0.0, 0.12, 0.24],
    [0.36, 0.02, 0.08, 0.27],
  ]) {
    addBoulder(mesh, rock, {
      center: new THREE.Vector3(x, y, z),
      size: new THREE.Vector3(size, size * 0.52, size * 0.75),
      seed: seed + x * 5,
      growth: 0.8,
    });
  }

  const foot = 0.23;
  const HELMET = [0, 1.26, 0.015] as const;
  const windows: [x: number, y: number, z: number, radius: number][] = [
    [0, 0.0, 1, 0.088],
    [-0.94, 0.04, 0.34, 0.062],
    [0.94, 0.04, 0.34, 0.062],
    [0, 0.86, 0.51, 0.056],
  ];
  const radius = 0.205;

  const suit: Distance = (x, height, z) => {
    const y = height - foot;
    const wrinkle =
      Math.sin(y * 44 + Math.sin(x * 14) * 1.6 + z * 9) * 0.0065 +
      Math.sin(y * 27 - x * 21) * 0.004;
    let body = ball(x, y, z, 0, 0.8, 0, 0.205, 0.27, 0.16);
    body = blend(body, ball(x, y, z, 0, 0.56, 0, 0.178, 0.13, 0.15), 0.08);
    for (const side of [-1, 1]) {
      const knee = side < 0 ? 0.03 : 0.075;
      body = blend(
        body,
        limb(x, y, z, [side * 0.095, 0.52, 0], [side * 0.125, 0.3, knee], 0.105, 0.088),
        0.06,
      );
      body = blend(
        body,
        limb(x, y, z, [side * 0.125, 0.3, knee], [side * 0.135, 0.1, 0.0], 0.09, 0.082),
        0.05,
      );
    }
    // One hand on the hip, the other raised in a greeting.
    body = blend(body, limb(x, y, z, [-0.19, 0.96, 0], [-0.375, 0.76, 0.0], 0.085, 0.072), 0.06);
    body = blend(body, limb(x, y, z, [-0.375, 0.76, 0], [-0.225, 0.62, 0.1], 0.071, 0.054), 0.04);
    body = blend(body, limb(x, y, z, [0.19, 0.96, 0], [0.4, 0.86, 0.045], 0.085, 0.072), 0.06);
    body = blend(body, limb(x, y, z, [0.4, 0.86, 0.045], [0.45, 1.13, 0.09], 0.071, 0.054), 0.04);
    return body + wrinkle;
  };
  /** Gloves, boots, belt and the breastplate. */
  const gear: Distance = (x, height, z) => {
    const y = height - foot;
    let part = ball(x, y, z, -0.205, 0.6, 0.12, 0.064, 0.056, 0.058);
    part = Math.min(part, ball(x, y, z, 0.455, 1.195, 0.095, 0.056, 0.072, 0.042));
    for (const [tipX, tipY] of [
      [0.408, 1.29],
      [0.441, 1.312],
      [0.475, 1.308],
      [0.506, 1.285],
    ]) {
      part = blend(
        part,
        limb(x, y, z, [0.456, 1.2, 0.095], [tipX, tipY, 0.1], 0.024, 0.017),
        0.014,
      );
    }
    part = blend(
      part,
      limb(x, y, z, [0.44, 1.17, 0.1], [0.382, 1.215, 0.115], 0.022, 0.017),
      0.014,
    );
    for (const side of [-1, 1]) {
      part = Math.min(part, box(x, y, z, [side * 0.14, 0.045, 0.045], [0.082, 0.05, 0.145], 0.04));
      part = Math.min(part, limb(x, y, z, [side * 0.135, 0.06, 0], [side * 0.135, 0.14, 0], 0.094));
    }
    // A belt with lead weights.
    const round = Math.sqrt(x * x + (z * 1.2) ** 2);
    part = Math.min(part, Math.max(Math.abs(round - 0.195) - 0.016, Math.abs(y - 0.58) - 0.03));
    for (const angle of [-0.75, 0, 0.75]) {
      part = Math.min(
        part,
        box(
          x,
          y,
          z,
          [Math.sin(angle) * 0.2, 0.58, Math.cos(angle) * 0.175],
          [0.042, 0.05, 0.03],
          0.012,
        ),
      );
    }
    // The breastplate spreads the weight of the helmet over the shoulders.
    const plate = ball(x, y, z, 0, 0.99, 0.01, 0.262, 0.135, 0.205);
    return Math.min(part, plate);
  };
  const helmet: Distance = (x, height, z) => {
    const y = height - foot;
    let part = ball(x, y, z, HELMET[0], HELMET[1], HELMET[2], radius);
    const collar = Math.hypot(Math.hypot(x, z - 0.01) - 0.165, y - 1.09) - 0.03;
    part = blend(part, collar, 0.03);
    return part;
  };

  const canvas = new THREE.Color('#8d7f5e');
  const patina = (point: THREE.Vector3, light: number) => {
    const { x, y, z } = point;
    const stain = bumps(x * 7 + seed, y * 6, z * 7);
    return color
      .clone()
      .lerp(VERDIGRIS, THREE.MathUtils.smoothstep(stain, -0.1, 0.55) * 0.6)
      .multiplyScalar(light);
  };
  const lightOf = (normal: THREE.Vector3) => 0.72 + 0.3 * normal.y;

  addSculpture(mesh, {
    min: [-0.5, foot + 0.02, -0.25],
    max: [0.56, foot + 1.16, 0.28],
    cell: 0.029,
    distance: suit,
    finish: (point, normal) => {
      const crease = Math.sin((point.y - foot) * 44 + Math.sin(point.x * 14) * 1.6 + point.z * 9);
      return {
        color: stoneColor(canvas, point, lightOf(normal) * (0.88 - crease * 0.13), 0.35),
        grain: -0.3,
      };
    },
  });
  addSculpture(mesh, {
    min: [-0.32, foot - 0.03, -0.26],
    max: [0.56, foot + 1.36, 0.28],
    cell: 0.022,
    distance: gear,
    finish: (point, normal) => ({ color: patina(point, lightOf(normal) * 0.82), grain: -0.3 }),
  });
  addSculpture(mesh, {
    min: [-0.27, foot + 1.02, -0.24],
    max: [0.27, foot + 1.52, 0.28],
    cell: 0.023,
    distance: helmet,
    finish: (point, normal) => ({ color: patina(point, lightOf(normal) * 1.08), grain: -0.18 }),
  });
  for (const [x, y, z, size] of windows) {
    const outward = new THREE.Vector3(x, y, z).normalize();
    addRoundWindow(mesh, {
      center: new THREE.Vector3(HELMET[0], foot + HELMET[1], HELMET[2]).addScaledVector(
        outward,
        radius * 0.985,
      ),
      outward,
      size,
      glass: new THREE.Color('#1d3f49'),
      glow: 0.1,
      finishAt: (point, up) => ({ color: patina(point, 0.7 + up * 0.4), grain: -0.18 }),
    });
  }

  // The air hose comes over the shoulder and ends in the sand.
  const hose = new THREE.CatmullRomCurve3(
    [
      [0.02, 1.4, -0.2],
      [0.12, 1.42, -0.3],
      [0.3, 1.05, -0.34],
      [0.42, 0.5, -0.24],
      [0.62, 0.1, -0.05],
      [0.85, 0.02, 0.18],
    ].map(([x, y, z]) => new THREE.Vector3(x, y, z)),
  );
  mesh.addTube(
    hose.getPoints(26).map((center, index) => ({
      center,
      radius: 0.023 + (index % 2) * 0.004,
      finish: { color: patina(center, 0.6), grain: -0.3 },
    })),
    7,
  );
}

/** A ship's anchor, half buried and leaning, with a rope wound around it. */
export function buildAnchor(mesh: MeshBuilder, color: THREE.Color, seed: number) {
  const lean = 0.3;
  const [cos, sin] = [Math.cos(lean), Math.sin(lean)];
  const lift = 0.2;
  const shape: Distance = (worldX, worldY, z) => {
    const x = worldX * cos + (worldY - lift) * sin;
    const y = -worldX * sin + (worldY - lift) * cos;
    const wide = Math.abs(x);

    // The shank, the crown and two curved arms.
    const shank = box(x, y, z, [0, 0.72, 0], [0.062 - y * 0.012, 0.74, 0.05], 0.022);
    const bow = Math.hypot(wide, y - 0.66);
    const thick = 0.082 - wide * 0.045;
    const arc = Math.max(Math.hypot(bow - 0.68, z) - thick, y - 0.44);
    let iron = blend(shank, arc, 0.07);
    // Broad palms near the ends of the arms.
    const angle = Math.atan2(wide, 0.66 - y);
    const palm = box(bow - 0.6, (angle - 0.98) * 0.66, z, [0, 0, 0], [0.045, 0.2, 0.15], 0.035);
    const taper = (angle - 0.86) * 0.62 + Math.abs(z) * 1.15 - 0.23;
    iron = blend(iron, Math.max(palm, taper * 0.7), 0.03);
    // The ring at the top.
    const ring = Math.hypot(Math.hypot(x, y - 1.6) - 0.125, z) - 0.027;
    iron = Math.min(iron, ring);
    return iron + bumps(worldX * 11 + seed, worldY * 11, z * 11) * 0.011;
  };
  addSculpture(mesh, {
    min: [-1.25, -0.22, -0.24],
    max: [0.85, 2.0, 0.24],
    cell: 0.024,
    distance: shape,
    finish: (point, normal) => {
      const { x, y, z } = point;
      const rust = bumps(x * 5 + seed, y * 5, z * 6);
      const crust = bumps(x * 13, y * 13 + seed, z * 13);
      const tone = color
        .clone()
        .lerp(RUST, THREE.MathUtils.smoothstep(rust, -0.25, 0.5) * 0.75)
        .lerp(VERDIGRIS, THREE.MathUtils.smoothstep(crust, 0.35, 0.75) * 0.45);
      return { color: tone.multiplyScalar(0.7 + 0.32 * normal.y), grain: -0.75 };
    },
  });

  // The stock is a wooden beam across the shank, held by iron bands.
  const at = (x: number, y: number, z = 0) =>
    new THREE.Vector3(x * cos - y * sin, x * sin + y * cos + lift, z);
  const wood = new THREE.Color('#6b4c33');
  mesh.addTube(
    [-1, -0.99, -0.6, -0.59, -0.45, -0.44, 0, 0.44, 0.45, 0.59, 0.6, 0.99, 1].map((share) => {
      const isBand = Math.abs(share) > 0.445 && Math.abs(share) < 0.595;
      return {
        center: at(share * 0.56, 1.33, share * 0.1),
        radius:
          Math.abs(share) === 1 ? 0.004 : (0.078 - Math.abs(share) * 0.026) * (isBand ? 1.18 : 1),
        finish: {
          color: (isBand ? color : wood)
            .clone()
            .multiplyScalar(0.85 + bumps(share * 9, seed, 1) * 0.2),
          grain: -0.6,
        },
      };
    }),
    9,
  );

  // The rope winds down the shank and trails over the sand.
  const rope = new THREE.Color('#b99a66');
  const turns = 3.2;
  const path: THREE.Vector3[] = [at(0.02, 1.49, 0.02)];
  for (let step = 0; step <= 44; step += 1) {
    const share = step / 44;
    const angle = share * turns * Math.PI * 2;
    path.push(at(Math.cos(angle) * 0.108, 1.22 - share * 0.72, Math.sin(angle) * 0.1));
  }
  path.push(at(0.3, 0.32, 0.18), new THREE.Vector3(0.3, 0.05, 0.34));
  path.push(new THREE.Vector3(0.62, 0.015, 0.42), new THREE.Vector3(0.98, 0.0, 0.3));
  const curve = new THREE.CatmullRomCurve3(path);
  const points = curve.getSpacedPoints(150);
  mesh.addTube(
    points.map((center, index) => ({
      center,
      radius: 0.0265,
      finish: {
        color: rope.clone().multiplyScalar(0.62 + (index % 3) * 0.17),
        grain: -0.4,
      },
    })),
    6,
  );
}
