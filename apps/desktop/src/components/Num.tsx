import { useEffect, useRef } from "react";
import { gsap, useEffectsLevel } from "../effects";

export function Num({ value, className = "" }: { value: number; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const at = useRef({ n: 0 });
  const { motion } = useEffectsLevel();
  useEffect(() => {
    const el = ref.current;
    const state = at.current;
    if (!el) return;
    const draw = () => {
      el.textContent = String(Math.round(state.n));
    };
    if (!motion) {
      state.n = value;
      draw();
      return;
    }
    const t = gsap.to(state, { n: value, duration: 0.9, ease: "power3.out", onUpdate: draw, onComplete: draw });
    return () => {
      t.kill();
    };
  }, [value, motion]);
  return (
    <span className={`tabular-nums ${className}`}>
      <span aria-hidden ref={ref}>
        {motion ? 0 : value}
      </span>
      <span className="sr-only">{value}</span>
    </span>
  );
}
