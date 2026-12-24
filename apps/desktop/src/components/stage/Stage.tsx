import { Component, ReactNode, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import {
  AdditiveBlending, BufferGeometry, CanvasTexture, Color, Curve, DataTexture, EquirectangularReflectionMapping, Group, LinearFilter, LinearMipmapLinearFilter, MeshBasicMaterial,
  MeshStandardMaterial, PMREMGenerator, RepeatWrapping, RGBAFormat, HalfFloatType, DataUtils, Sprite, SpriteMaterial, TubeGeometry, UnsignedByteType, Vector2, Vector3,
} from "three";
import { invoke } from "@tauri-apps/api/core";
import { gsap, useEffectsLevel } from "../../effects";
import { grow, markOutlines, shadeNear, solid } from "./solid";
import { Pose, spin, stage, useStage } from "./store";

const FOV = 26;
const UNITS = 2.62;
const ROOM = 1.5;
const DISTANCE = (UNITS * ROOM) / 2 / Math.tan((FOV * Math.PI) / 360);
const RING = 1.24;
const RING_SEGMENTS = 220;
const RING_SIDES = 10;
const devHash = import.meta.env.DEV ? new URLSearchParams(location.hash.slice(1)) : new URLSearchParams();

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

function studio(): DataTexture {
  const W = 256;
  const H = 128;
  const d = new Uint16Array(W * H * 4);
  const half = (n: number) => DataUtils.toHalfFloat(n);
  const panel = (az: number, el: number, azc: number, elc: number, ha: number, he: number, f: number) =>
    (1 - smooth(ha - f, ha + f, Math.abs(((az - azc + 540) % 360) - 180))) * (1 - smooth(he - f, he + f, Math.abs(el - elc)));
  for (let y = 0; y < H; y++) {
    const el = (y / H - 0.5) * 180;
    for (let x = 0; x < W; x++) {
      const az = (x / W - 0.5) * 360;
      const v =
        0.07 + 0.14 * smooth(-30, 90, el) + 4.6 * panel(az, el, 100, 64, 120, 19, 7) + 9 * panel(az, el, -132, 18, 14, 30, 5) + 5 * panel(az, el, 52, 22, 12, 28, 6) +
        0.95 * panel(az, el, 166, -2, 30, 22, 26) + 0.2 * panel(az, el, 138, -22, 40, 24, 24) + 0.34 * panel(az, el, 62, -20, 28, 20, 20) + 0.9 * panel(az, el, -60, -46, 120, 9, 7);
      const i = (y * W + x) * 4;
      d[i] = half(v * 0.985);
      d[i + 1] = half(v);
      d[i + 2] = half(v * 1.03);
      d[i + 3] = half(1);
    }
  }
  const t = new DataTexture(d, W, H, RGBAFormat, HalfFloatType);
  t.mapping = EquirectangularReflectionMapping;
  t.minFilter = t.magFilter = LinearFilter;
  t.wrapS = RepeatWrapping;
  t.needsUpdate = true;
  return t;
}

function grain(): DataTexture {
  const S = 256;
  const d = new Uint8Array(S * S * 4);
  let seed = 11;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let y = 0; y < S; y++) {
    const row = rand();
    let drift = rand();
    for (let x = 0; x < S; x++) {
      if (rand() < 0.03) drift = rand();
      d.fill(Math.min(255, (0.74 + 0.17 * row + 0.12 * drift + 0.03 * rand()) * 240), (y * S + x) * 4, (y * S + x) * 4 + 3);
      d[(y * S + x) * 4 + 3] = 255;
    }
  }
  const t = new DataTexture(d, S, S, RGBAFormat, UnsignedByteType);
  t.wrapS = t.wrapT = RepeatWrapping;
  t.minFilter = LinearMipmapLinearFilter;
  t.magFilter = LinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}

class Orbit extends Curve<Vector3> {
  constructor() {
    super();
  }

  getPoint(t: number, into = new Vector3()): Vector3 {
    const a = t * Math.PI * 2;
    return into.set(Math.sin(a) * RING, Math.cos(a) * RING, 0);
  }
}

function halo(): CanvasTexture {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d");
  if (g) {
    const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    r.addColorStop(0, "rgba(255,255,255,.9)");
    r.addColorStop(0.28, "rgba(255,255,255,.32)");
    r.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = r;
    g.fillRect(0, 0, 128, 128);
  }
  return new CanvasTexture(c);
}

interface Parts {
  solids: BufferGeometry[];
  seam: BufferGeometry;
  ring: TubeGeometry;
  arc: TubeGeometry;
  body: MeshStandardMaterial;
  bright: MeshStandardMaterial;
  wire: MeshStandardMaterial;
  light: MeshBasicMaterial;
  halo: SpriteMaterial;
}

function buildParts(): Parts {
  const [top, middle, bottom] = markOutlines();
  const from = new Vector2(0.58, 0.71);
  const to = new Vector2(-0.58, -0.71);
  const brushed = grain();
  return {
    solids: [shadeNear(solid(top, 0.36, 0.035, 5), from, to, 0.42, 0.5), shadeNear(solid(middle, 0.46, 0.035, 5), from, to, 0.02, 0), shadeNear(solid(bottom, 0.36, 0.035, 5), from, to, 0.42, 0.5)],
    seam: solid(grow(middle, 0.02), 0.05, 0.002, 1),
    ring: new TubeGeometry(new Orbit(), RING_SEGMENTS, 0.011, RING_SIDES, true),
    arc: new TubeGeometry(new Orbit(), RING_SEGMENTS, 0.019, RING_SIDES, true),
    body: new MeshStandardMaterial({ color: 0x747983, metalness: 1, roughness: 0.42, roughnessMap: brushed, vertexColors: true }),
    bright: new MeshStandardMaterial({ color: 0xccd0d7, metalness: 1, roughness: 0.3, roughnessMap: brushed, vertexColors: true }),
    wire: new MeshStandardMaterial({ color: 0xb4b9c1, metalness: 1, roughness: 0.25 }),
    light: new MeshBasicMaterial({ color: 0x4fc1f7, toneMapped: false }),
    halo: new SpriteMaterial({ map: halo(), color: 0x2f9fe0, transparent: true, blending: AdditiveBlending, depthWrite: false, opacity: 0.3, toneMapped: false }),
  };
}

const POSE: Record<Pose, { yaw: number; pitch: number; roll: number; sway: number; follow: number; open: number }> = {
  discover: { yaw: -0.5, pitch: 0.14, roll: 0.04, sway: 0.16, follow: 0.34, open: 0 },
  downloads: { yaw: -0.42, pitch: 0.2, roll: 0, sway: 0.1, follow: 0.24, open: 0 },
  about: { yaw: -0.46, pitch: 0.16, roll: 0, sway: 0.2, follow: 0.3, open: 0 },
};
const APART: { at: [number, number, number]; turn: [number, number, number] }[] = [
  { at: [-0.34, 0.66, 0.36], turn: [0.42, -0.34, 0.12] },
  { at: [0.05, 0, 0.12], turn: [0, 0.5, 0] },
  { at: [0.34, -0.66, -0.3], turn: [-0.42, 0.34, -0.12] },
];
const INTRO_S = 1.7;
const REST_AFTER_MS = 12_000;

function Machine({ animate }: { animate: boolean }) {
  const { theme, palette } = useEffectsLevel();
  const { slot } = useStage();
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const setDpr = useThree((s) => s.setDpr);
  const invalidate = useThree((s) => s.invalidate);
  const parts = useMemo(buildParts, []);
  const rig = useRef<Group>(null);
  const pieces = useRef<(Group | null)[]>([]);
  const orbit = useRef<Group>(null);
  const glow = useRef<Sprite>(null);
  const now = useRef({ yaw: -0.5, pitch: 0.14, roll: 0, open: 0, arc: 0.14, orbit: 0, energy: 0.5, intro: animate ? 0 : 1, time: 0, px: 0, py: 0, wx: 0, wy: 0, placed: false, met: false, awake: 0, pace: 1 });

  useEffect(() => {
    const pmrem = new PMREMGenerator(gl);
    const map = studio();
    const target = pmrem.fromEquirectangular(map);
    scene.environment = target.texture;
    map.dispose();
    pmrem.dispose();
    invalidate();
    return () => {
      scene.environment = null;
      target.dispose();
    };
  }, [gl, scene, invalidate]);

  useEffect(
    () => () => {
      [...parts.solids, parts.seam, parts.ring, parts.arc, parts.body, parts.bright, parts.wire, parts.light, parts.halo].forEach((x) => x.dispose());
      parts.halo.map?.dispose();
      parts.body.roughnessMap?.dispose();
    },
    [parts],
  );

  useEffect(() => {
    const light = theme === "light";
    parts.light.color = new Color(palette.accent);
    parts.halo.color = new Color(palette.accent);
    parts.body.color.set(light ? 0x868c96 : 0x747983);
    parts.halo.blending = AdditiveBlending;
    invalidate();
  }, [theme, palette, parts, invalidate]);

  useEffect(() => {
    const n = now.current;
    if (!slot) {
      n.placed = false;
      return;
    }
    if (!n.placed && animate) n.intro = n.met ? 0.42 : 0;
    if (!animate) n.intro = 1;
    n.placed = n.met = true;
    n.awake = performance.now();
    invalidate();
  }, [slot, animate, invalidate]);

  useEffect(() => {
    if (!animate || !slot) {
      invalidate();
      return;
    }
    let timer = 0;
    let frame = 0;
    let scrolled = 0;
    let focused = document.hasFocus();
    let visible = true;
    let slow = 0;
    let before = 0;
    const lively = () => {
      const n = now.current;
      const s = stage.get();
      return n.intro < 1 || spin.held || Math.abs(spin.vx) + Math.abs(spin.vy) > 0.05 || s.progress !== null || s.working || performance.now() - n.awake < 1600;
    };
    const loop = (at?: number) => {
      timer = frame = 0;
      if (document.hidden || !visible) return;
      if (now.current.pace < 0.02 && !lively()) {
        before = 0;
        return;
      }
      const scrolling = performance.now() - scrolled < 200;
      if (!scrolling) invalidate();
      if (at && before && !scrolling) {
        const gap = at - before;
        slow = gap > 34 && gap < 400 ? slow + 1 : Math.max(0, slow - 0.5);
        if (slow > 90) {
          slow = -1e9;
          setDpr(1);
          invoke("log", { message: "stage: slow frames, resolution lowered" }).catch(() => {});
        }
      }
      if (!scrolling && focused && lively()) {
        before = at ?? 0;
        frame = requestAnimationFrame(loop);
      } else {
        before = 0;
        timer = window.setTimeout(loop, scrolling ? 90 : focused ? 1000 / 30 : 1000 / 8);
      }
    };
    const restart = () => {
      window.clearTimeout(timer);
      cancelAnimationFrame(frame);
      before = 0;
      loop();
    };
    const onMove = (e: PointerEvent) => {
      const n = now.current;
      n.wx = (e.clientX / window.innerWidth) * 2 - 1;
      n.wy = (e.clientY / window.innerHeight) * 2 - 1;
      const sleeping = performance.now() - n.awake > 1500;
      n.awake = performance.now();
      if (sleeping && !frame) restart();
    };
    const onFocus = () => {
      focused = true;
      now.current.awake = performance.now();
      restart();
    };
    const onBlur = () => {
      focused = false;
    };
    const onScroll = () => {
      scrolled = performance.now();
    };
    const io = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      if (visible) restart();
    });
    io.observe(gl.domElement);
    const off = stage.subscribe(restart);
    document.addEventListener("scroll", onScroll, { capture: true, passive: true });
    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("focus", onFocus);
    window.addEventListener("blur", onBlur);
    document.addEventListener("visibilitychange", restart);
    loop();
    return () => {
      window.clearTimeout(timer);
      cancelAnimationFrame(frame);
      io.disconnect();
      off();
      document.removeEventListener("scroll", onScroll, { capture: true });
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("focus", onFocus);
      window.removeEventListener("blur", onBlur);
      document.removeEventListener("visibilitychange", restart);
    };
  }, [animate, slot, gl, invalidate, setDpr]);

  useFrame((_, delta) => {
    const group = rig.current;
    const s = stage.get();
    if (!group || !s.slot) return;
    const n = now.current;
    const pose = POSE[s.slot.pose];
    const dt = animate ? Math.min(0.06, delta) : 1;
    const toward = (from: number, to: number, speed: number) => (animate ? from + (to - from) * (1 - Math.exp(-dt * speed)) : to);
    const awake = s.progress !== null || s.working || spin.held || performance.now() - n.awake < REST_AFTER_MS;
    if (animate) {
      n.pace = toward(n.pace, awake ? 1 : 0, awake ? 4 : 1.4);
      n.time += dt * n.pace;
      n.intro = Math.min(1, n.intro + dt / INTRO_S);
      if (!spin.held) {
        spin.y += spin.vy * dt;
        spin.x += spin.vx * dt;
        spin.vy *= Math.exp(-dt * 1.7);
        spin.vx *= Math.exp(-dt * 3);
        spin.x *= Math.exp(-dt * 0.9);
        const home = Math.round(spin.y / (Math.PI * 2)) * Math.PI * 2;
        if (Math.abs(spin.vy) < 0.35) spin.y += (home - spin.y) * (1 - Math.exp(-dt * 0.9));
      }
    }
    const progress = s.progress;
    const wantOpen = progress === null ? (s.working ? 0.16 + 0.1 * Math.sin(n.time * 2.1) : spin.held ? 0.22 : pose.open) : Math.pow(1 - progress, 1.15) * 0.92;
    n.px = toward(n.px, n.wx, 3.2);
    n.py = toward(n.py, n.wy, 3.2);
    n.yaw = toward(n.yaw, pose.yaw, 3);
    n.pitch = toward(n.pitch, pose.pitch, 3);
    n.roll = toward(n.roll, pose.roll, 3);
    n.open = toward(n.open, wantOpen, 3.4);
    n.arc = toward(n.arc, progress === null ? (s.working ? 0.3 : 0.13) : Math.max(0.004, progress), 5);
    const lock = Math.exp(-Math.pow((n.intro - 0.74) / 0.07, 2));
    n.energy = toward(n.energy, (progress !== null || s.working ? 0.85 : 0.42) + lock * 1.6, 7);

    const settle = 1 - Math.pow(1 - n.intro, 4);
    group.scale.setScalar(0.9 + 0.1 * settle);
    group.rotation.set(
      n.pitch + n.py * pose.follow * 0.55 + Math.sin(n.time * 0.31) * pose.sway * 0.25 + spin.x,
      n.yaw + n.px * pose.follow + Math.sin(n.time * 0.42) * pose.sway + spin.y + (1 - settle) * -1.5,
      n.roll,
    );
    APART.forEach((a, i) => {
      const piece = pieces.current[i];
      if (!piece) return;
      const t = Math.min(1, Math.max(0, (n.intro - i * 0.085) / 0.72));
      const e = t >= 1 ? 0 : Math.pow(2, -9 * t) * (1 - t);
      const k = n.open + e * 1.3;
      piece.position.set(a.at[0] * k, a.at[1] * k, a.at[2] * k);
      piece.rotation.set(a.turn[0] * k, a.turn[1] * k, a.turn[2] * k);
    });
    if (orbit.current) {
      n.orbit += dt * n.pace * (progress !== null ? 0 : s.working ? 2.3 : 0.38);
      const hold = progress !== null ? Math.round(n.orbit / (Math.PI * 2)) * Math.PI * 2 : n.orbit;
      if (animate) n.orbit = toward(n.orbit, hold, 6);
      orbit.current.rotation.z = -n.orbit;
    }
    const perSegment = RING_SIDES * 6;
    parts.ring.setDrawRange(0, Math.round(RING_SEGMENTS * smooth(0.25, 0.95, n.intro)) * perSegment);
    parts.arc.setDrawRange(0, n.intro < 0.5 ? 0 : Math.max(1, Math.round(RING_SEGMENTS * n.arc * smooth(0.5, 1, n.intro))) * perSegment);
    parts.halo.opacity = Math.min(1, n.energy * (theme === "light" ? 0.08 : 0.2));
    glow.current?.scale.setScalar(3.1 + n.energy * 0.5);
    scene.environmentRotation.y = Math.sin(n.time * 0.23) * 0.35 + n.px * 0.25;
  });

  return (
    <group ref={rig}>
      <sprite ref={glow} material={parts.halo} position={[0, 0, -0.9]} renderOrder={-1} />
      {parts.solids.map((g, i) => (
        <group key={i} ref={(el) => { pieces.current[i] = el; }}>
          <mesh geometry={g} material={i === 1 ? parts.bright : parts.body} />
          {i === 1 && <mesh geometry={parts.seam} material={parts.light} />}
        </group>
      ))}
      <group rotation={[1.2, 0.34, 0]}>
        <mesh geometry={parts.ring} material={parts.wire} />
        <group ref={orbit}>
          <mesh geometry={parts.arc} material={parts.light} />
        </group>
      </group>
    </group>
  );
}

class Guard extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(error: unknown) {
    invoke("log", { message: `stage: webgl off (${String(error)})` }).catch(() => {});
    stage.set({ webgl: "off" });
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

function usePlacement() {
  const { slot, webgl } = useStage();
  const { motion } = useEffectsLevel();
  const box = useRef<HTMLDivElement>(null);
  const last = useRef<DOMRect | null>(null);
  const on = webgl === "on";
  useLayoutEffect(() => {
    const el = box.current;
    const host = el?.parentElement;
    if (!el || !host || !slot) {
      last.current = null;
      return;
    }
    const place = () => {
      const a = slot.el.getBoundingClientRect();
      if (!a.width) return;
      const b = host.getBoundingClientRect();
      const side = Math.round(Math.min(a.width, a.height) * ROOM);
      el.style.width = el.style.height = `${side}px`;
      el.style.left = `${Math.round(a.left - b.left + a.width / 2 - side / 2)}px`;
      el.style.top = `${Math.round(a.top - b.top + host.scrollTop + a.height / 2 - side / 2)}px`;
    };
    const from = last.current;
    gsap.killTweensOf(el);
    gsap.set(el, { clearProps: "transform" });
    place();
    if (from && motion && on) {
      const to = el.getBoundingClientRect();
      gsap.from(el, { x: from.left + from.width / 2 - to.left - to.width / 2, y: from.top + from.height / 2 - to.top - to.height / 2, scale: from.width / to.width, duration: 1.1, ease: "expo.inOut", force3D: true, clearProps: "transform" });
    }
    const watch = new ResizeObserver(place);
    watch.observe(slot.el);
    watch.observe(host);
    return () => {
      last.current = el.getBoundingClientRect();
      watch.disconnect();
    };
  }, [slot, motion, on]);
  return { box, on: on && !!slot };
}

export default function Stage() {
  const { level } = useEffectsLevel();
  const { box, on } = usePlacement();
  const [lost, setLost] = useState(false);
  useEffect(() => {
    if (devHash.has("nowebgl")) {
      stage.set({ webgl: "off" });
      setLost(true);
    }
  }, []);
  if (lost) return null;
  return (
    <div ref={box} aria-hidden className={`stage ${on ? "on" : ""}`}>
      <Guard>
        <Canvas
          dpr={Math.min(2, Math.max(1.5, window.devicePixelRatio || 1))}
          resize={{ offsetSize: true, scroll: false }}
          frameloop="demand"
          camera={{ fov: FOV, position: [0, 0, DISTANCE], near: 1, far: 30 }}
          style={{ position: "absolute", inset: 0, width: "100%", height: "100%", pointerEvents: "none" }}
          gl={{ antialias: true, alpha: true, stencil: false, powerPreference: "low-power" }}
          onCreated={({ gl }) => {
            gl.setClearColor(0x000000, 0);
            const ctx = gl.getContext();
            invoke("log", { message: `stage: webgl on ${ctx.getParameter(ctx.RENDERER)}` }).catch(() => {});
            gl.domElement.addEventListener("webglcontextlost", () => {
              stage.set({ webgl: "off" });
              setLost(true);
            });
            requestAnimationFrame(() => stage.set({ webgl: "on" }));
          }}
        >
          <Machine animate={level === "full"} />
        </Canvas>
      </Guard>
    </div>
  );
}
