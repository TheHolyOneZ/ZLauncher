import { useEffect, useRef } from "react";
import { gsap, useEffectsLevel } from "../effects";

const files = import.meta.glob<string>("../assets/objects/*.webp", { eager: true, query: "?url", import: "default" });
const url = (file: string) => files[`../assets/objects/${file}.webp`] ?? "";

export type ObjName =
  | "developer" | "security" | "files" | "gaming" | "writing" | "system" | "discord" | "library" | "download"
  | "search" | "chat" | "assistant" | "favorites" | "settings" | "build" | "update" | "mark";

const FRAMES = 21;
const SIDE = 256;
export const REST = 10;

const CATEGORY: Record<string, ObjName> = {
  "Developer tools": "developer",
  "Security & privacy": "security",
  "Files & media": "files",
  "Gaming & modding": "gaming",
  "Writing & productivity": "writing",
  "System & desktop": "system",
  Discord: "discord",
};
export const categoryObj = (category: string | null | undefined): ObjName => CATEGORY[category ?? ""] ?? "build";

interface Sheet {
  frames: Promise<ImageBitmap | null>;
  users: number;
  timer: number;
}

const LINGER_MS = 20_000;
const sheets = new Map<ObjName, Sheet>();

function borrow(name: ObjName): Promise<ImageBitmap | null> {
  let s = sheets.get(name);
  if (!s) {
    const img = new Image();
    img.src = url(`${name}.sheet`);
    s = { frames: img.decode().then(() => createImageBitmap(img)).catch(() => null), users: 0, timer: 0 };
    sheets.set(name, s);
  }
  window.clearTimeout(s.timer);
  s.users++;
  return s.frames;
}

function giveBack(name: ObjName) {
  const s = sheets.get(name);
  if (!s || --s.users > 0) return;
  s.timer = window.setTimeout(() => {
    sheets.delete(name);
    void s.frames.then((f) => f?.close());
  }, LINGER_MS);
}

export function Obj({ name, size, className = "", rest = REST, intro = false, turnWith }: { name: ObjName; size?: number; className?: string; rest?: number; intro?: boolean; turnWith?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const { motion } = useEffectsLevel();

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const area = (turnWith ? el.closest<HTMLElement>(turnWith) : null) ?? el;
    const at = { f: intro && motion ? 0 : rest };
    let frames: ImageBitmap | null = null;
    let borrowed = false;
    let gone = false;
    let shown = -1;
    let side = 0;
    let span: DOMRect | null = null;
    const draw = () => {
      const f = Math.max(0, Math.min(FRAMES - 1, Math.round(at.f)));
      if (!frames || !side || (f === shown && side === el.width)) return;
      shown = f;
      if (side !== el.width) el.width = el.height = side;
      const g = el.getContext("2d");
      if (!g) return;
      g.imageSmoothingQuality = "high";
      g.clearRect(0, 0, side, side);
      g.drawImage(frames, f * SIDE, 0, SIDE, SIDE, 0, 0, side, side);
    };
    const redraw = () => {
      shown = -1;
      draw();
    };
    const turn = (f: number, duration: number) => gsap.to(at, { f, duration, ease: "power3.out", overwrite: true, onUpdate: draw });
    const seen = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return;
      seen.disconnect();
      borrowed = true;
      void borrow(name).then((s) => {
        if (gone) return;
        frames = s;
        draw();
        if (intro && motion) turn(rest, 1.3);
      });
    });
    seen.observe(el);
    const resized = new ResizeObserver(([e]) => {
      side = Math.min(SIDE, Math.round(e.contentRect.width * Math.min(2, window.devicePixelRatio || 1)));
      span = null;
      draw();
    });
    resized.observe(el);
    el.addEventListener("contextrestored", redraw);
    const move = (e: PointerEvent) => {
      span ??= area.getBoundingClientRect();
      turn(((e.clientX - span.left) / Math.max(1, span.width)) * (FRAMES - 1), 0.55);
    };
    const leave = () => {
      span = null;
      turn(rest, 0.9);
    };
    if (motion) {
      area.addEventListener("pointermove", move, { passive: true });
      area.addEventListener("pointerleave", leave);
    }
    return () => {
      gone = true;
      seen.disconnect();
      resized.disconnect();
      el.removeEventListener("contextrestored", redraw);
      area.removeEventListener("pointermove", move);
      area.removeEventListener("pointerleave", leave);
      gsap.killTweensOf(at);
      if (borrowed) giveBack(name);
    };
  }, [motion, rest, intro, turnWith, name]);

  return <canvas ref={ref} aria-hidden width={1} height={1} className={`obj ${className}`} style={{ width: size, height: size }} />;
}

export function ObjStill({ name, className = "", size }: { name: ObjName; className?: string; size?: number }) {
  return <img src={url(name)} alt="" aria-hidden draggable={false} decoding="async" width={size} height={size} className={className} />;
}
