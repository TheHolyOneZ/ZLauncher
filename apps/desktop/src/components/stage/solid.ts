import { BufferAttribute, BufferGeometry, ShapeUtils, Vector2 } from "three";

const CREASE = Math.cos(0.7);

interface Ring {
  pts: Vector2[];
  miter: Vector2[];
  from: Vector2[];
  to: Vector2[];
}

function tidy(points: Vector2[]): Vector2[] {
  const out: Vector2[] = [];
  for (const p of points) if (!out.length || out[out.length - 1].distanceTo(p) > 1e-3) out.push(p.clone());
  while (out.length > 3 && out[0].distanceTo(out[out.length - 1]) <= 1e-3) out.pop();
  return out;
}

function ring(points: Vector2[]): Ring {
  const pts = tidy(points);
  if (ShapeUtils.isClockWise(pts)) pts.reverse();
  const n = pts.length;
  const edge = pts.map((p, i) => {
    const d = pts[(i + 1) % n].clone().sub(p).normalize();
    return new Vector2(d.y, -d.x);
  });
  const before = (i: number) => edge[(i + n - 1) % n];
  const soft = (a: Vector2, b: Vector2) => a.clone().add(b).normalize();
  return {
    pts,
    miter: pts.map((_, i) => before(i).clone().add(edge[i]).divideScalar(Math.max(0.12, 1 + before(i).dot(edge[i])))),
    from: pts.map((_, i) => (before(i).dot(edge[i]) > CREASE ? soft(before(i), edge[i]) : edge[i])),
    to: pts.map((_, i) => (edge[i].dot(edge[(i + 1) % n]) > CREASE ? soft(edge[i], edge[(i + 1) % n]) : edge[i])),
  };
}

export function grow(points: Vector2[], by: number): Vector2[] {
  const r = ring(points);
  return r.pts.map((p, i) => p.clone().addScaledVector(r.miter[i], by));
}

export function solid(points: Vector2[], depth: number, bevel: number, segs: number): BufferGeometry {
  const r = ring(points);
  const n = r.pts.length;
  const pos: number[] = [];
  const nor: number[] = [];
  const put = (v: number[]) => {
    pos.push(v[0], v[1], v[2]);
    nor.push(v[3], v[4], v[5]);
  };
  const layers: [number, number, number, number][] = [];
  for (let i = 0; i <= segs; i++) {
    const t = (i / segs) * (Math.PI / 2);
    layers.push([bevel * (1 - Math.sin(t)), -depth / 2 + bevel * (1 - Math.cos(t)), Math.sin(t), -Math.cos(t)]);
  }
  for (let i = segs; i >= 0; i--) {
    const [inset, z, side, face] = layers[i];
    layers.push([inset, -z, side, -face]);
  }
  for (let l = 0; l < layers.length - 1; l++) {
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const corner = (k: number, [inset, z, side, face]: (typeof layers)[number], normal: Vector2) => [
        r.pts[k].x - r.miter[k].x * inset, r.pts[k].y - r.miter[k].y * inset, z, normal.x * side, normal.y * side, face,
      ];
      const v = [corner(i, layers[l], r.from[i]), corner(j, layers[l], r.to[i]), corner(j, layers[l + 1], r.to[i]), corner(i, layers[l + 1], r.from[i])];
      for (const k of [0, 1, 2, 0, 2, 3]) put(v[k]);
    }
  }
  const face = r.pts.map((p, i) => p.clone().addScaledVector(r.miter[i], -bevel));
  for (const tri of ShapeUtils.triangulateShape(face, [])) {
    const [a, b, c] = tri.map((i) => face[i]);
    const front = (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x) > 0 ? [a, b, c] : [a, c, b];
    for (const p of front) put([p.x, p.y, depth / 2, 0, 0, 1]);
    for (const p of [front[0], front[2], front[1]]) put([p.x, p.y, -depth / 2, 0, 0, -1]);
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute("normal", new BufferAttribute(new Float32Array(nor), 3));
  const uv = new Float32Array((pos.length / 3) * 2);
  for (let i = 0; i < pos.length / 3; i++) {
    uv[i * 2] = pos[i * 3] * 0.5;
    uv[i * 2 + 1] = pos[i * 3 + 1] * 0.5 + pos[i * 3 + 2] * 0.5;
  }
  g.setAttribute("uv", new BufferAttribute(uv, 2));
  return g;
}

export function shadeNear(g: BufferGeometry, a: Vector2, b: Vector2, reach: number, depth: number): BufferGeometry {
  const pos = g.getAttribute("position");
  const color = new Float32Array(pos.count * 3);
  const along = b.clone().sub(a).normalize();
  for (let i = 0; i < pos.count; i++) {
    const far = Math.abs((pos.getX(i) - a.x) * along.y - (pos.getY(i) - a.y) * along.x);
    const t = Math.min(1, Math.max(0, (far - 0.1) / reach));
    const back = Math.min(1, Math.max(0, 0.5 - pos.getZ(i) * 1.6));
    color.fill((1 - depth * (1 - t * (2 - t))) * (1 - back * 0.25), i * 3, i * 3 + 3);
  }
  g.setAttribute("color", new BufferAttribute(color, 3));
  return g;
}

const Z_PATHS = [
  "M208 448L352 300C385 268 410 258 450 258L640 260C780 262 870 205 972 120L680 405L490 405C445 405 420 418 405 448Z",
  "M888 260L947 260L947 412L352 1003L274 1003L274 866Z",
  "M270 1138L565 855L755 853C790 853 805 838 820 818L1022 818L875 962C845 992 815 1003 770 1003L590 1003C470 1003 370 1060 270 1138Z",
];

export function markOutlines(): Vector2[][] {
  return Z_PATHS.map((d) => {
    const pts: Vector2[] = [];
    const put = (x: number, y: number) => pts.push(new Vector2((x - 615) / 520, -(y - 629) / 520));
    let at: [number, number] = [0, 0];
    for (const [, cmd, args] of d.matchAll(/([MLC])([^MLCZ]*)/g)) {
      const v = args.trim().split(/[\s,]+/).map(Number);
      if (cmd === "C") {
        for (let i = 1; i <= 12; i++) {
          const t = i / 12, u = 1 - t;
          const mix = (k: 0 | 1) => u * u * u * at[k] + 3 * u * u * t * v[k] + 3 * u * t * t * v[2 + k] + t * t * t * v[4 + k];
          put(mix(0), mix(1));
        }
        at = [v[4], v[5]];
      } else {
        put(v[0], v[1]);
        at = [v[0], v[1]];
      }
    }
    return pts;
  });
}
