/**
 * A moving net of light, like sun through a rippled surface.
 * Returns 0 for the dark cells and up to 1 on the bright lines.
 * Shared by the sand and the fish so the light reads as one source.
 */
export const CAUSTICS_GLSL = `
  float causticNet(vec2 p, float time) {
    vec2 q = p;
    q += 0.55 * vec2(sin(q.y * 1.3 + time * 0.7), cos(q.x * 1.1 - time * 0.6));
    q += 0.35 * vec2(sin(q.y * 2.3 - time * 0.9), cos(q.x * 2.1 + time * 0.8));
    float net = abs(sin(q.x * 1.6) * cos(q.y * 1.6));

    q = p * 1.7 + 4.0;
    q += 0.5 * vec2(cos(q.y * 1.2 - time * 0.8), sin(q.x * 1.4 + time * 0.7));
    float fine = abs(sin(q.x * 1.3) * cos(q.y * 1.3));

    float lines = 1.0 - smoothstep(0.0, 0.42, net);
    float detail = 1.0 - smoothstep(0.0, 0.5, fine);
    return lines * lines * (0.45 + 0.55 * detail);
  }
`;
