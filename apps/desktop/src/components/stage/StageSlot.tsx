import { PointerEvent, useEffect, useRef } from "react";
import { useEffectsLevel } from "../../effects";
import mark from "../../assets/mark.webp";
import { Pose, spin, stage, useStage } from "./store";

export function StageSlot({ pose, active = true, progress = null, working = false, draggable = false, className = "" }: { pose: Pose; active?: boolean; progress?: number | null; working?: boolean; draggable?: boolean; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const { level } = useEffectsLevel();
  const { webgl } = useStage();
  const last = useRef<{ x: number; y: number; t: number } | null>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el || !active) return;
    stage.set({ slot: { el, pose } });
    return () => {
      if (stage.get().slot?.el === el) stage.set({ slot: null, progress: null, working: false });
      spin.held = false;
    };
  }, [active, pose]);
  useEffect(() => {
    if (active) stage.set({ progress, working });
  }, [active, progress, working]);

  const down = (e: PointerEvent<HTMLDivElement>) => {
    if (!draggable || e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    last.current = { x: e.clientX, y: e.clientY, t: performance.now() };
    spin.held = true;
    spin.vx = spin.vy = 0;
  };
  const move = (e: PointerEvent<HTMLDivElement>) => {
    const from = last.current;
    if (!from) return;
    const now = performance.now();
    const dt = Math.max(0.008, (now - from.t) / 1000);
    const dy = (e.clientX - from.x) * 0.0085;
    const dx = (e.clientY - from.y) * 0.0065;
    spin.y += dy;
    spin.x = Math.max(-1.1, Math.min(1.1, spin.x + dx));
    spin.vy = spin.vy * 0.6 + (dy / dt) * 0.4;
    spin.vx = spin.vx * 0.6 + (dx / dt) * 0.4;
    last.current = { x: e.clientX, y: e.clientY, t: now };
  };
  const up = () => {
    last.current = null;
    spin.held = false;
  };

  const still = level === "off" || webgl === "off";
  return (
    <div
      ref={ref}
      aria-hidden
      className={`${draggable ? "cursor-grab touch-none active:cursor-grabbing" : "pointer-events-none"} ${className}`}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={up}
    >
      {still && <img src={mark} alt="" draggable={false} decoding="async" className="h-full w-full object-contain" />}
    </div>
  );
}
