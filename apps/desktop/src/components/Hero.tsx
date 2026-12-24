import { CSSProperties, useEffect, useLayoutEffect, useRef, useState } from "react";
import { canPlayVideo, Job, Library, OS_LABEL, osesOf, Project, summary } from "../api";
import { Action } from "./Action";
import { Picture } from "./Picture";
import { StageSlot } from "./stage/StageSlot";
import { hideVideo, pauseVideo, resumeVideo, showVideo } from "./videoPool";
import { leaveFrom } from "./morph";
import { gsap, useEffectsLevel, useGSAP } from "../effects";

const ROTATE_MS = 9000;
const TURN = "rotateY(-17deg) rotateX(5deg)";

function slabStyle(place: number, count: number, motion: boolean): CSSProperties {
  const gone = place === count - 1 && count > 3;
  const at = gone ? `translate3d(-30%, 9%, 190px) rotateY(-44deg) rotateX(7deg)` : `translate3d(${Math.min(place, 3) * 8.5}%, ${Math.min(place, 3) * -10.5}%, ${Math.min(place, 3) * -170}px) ${TURN}`;
  return {
    transform: at,
    opacity: gone || place > 2 ? 0 : 1,
    zIndex: gone ? count + 1 : count - place,
    transition: motion ? `transform 1.05s var(--out), opacity ${gone ? ".45s" : ".7s"} ease` : "none",
    pointerEvents: place === 0 ? "auto" : "none",
  };
}

export function Hero({ items, lib, jobs, open, active = true }: { items: Project[]; lib: Library; jobs: Record<string, Job>; open: (id: string) => void; active?: boolean }) {
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);
  const count = items.length;
  const at = count ? i % count : 0;
  const p = items[at];

  const root = useRef<HTMLElement>(null);
  const faces = useRef<(HTMLDivElement | null)[]>([]);
  const deck = useRef<HTMLDivElement>(null);
  const copy = useRef<HTMLDivElement>(null);
  const [inView, setInView] = useState(true);
  const { motion } = useEffectsLevel();

  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setInView(e.isIntersecting), { threshold: 0.05 });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const mp4 = p?.video && canPlayVideo ? p.video.mp4 : null;
  useLayoutEffect(() => {
    const el = faces.current[at];
    if (!el || !mp4) {
      hideVideo("hero");
      return;
    }
    const t = window.setTimeout(() => showVideo("hero", el, mp4), motion ? 700 : 0);
    return () => window.clearTimeout(t);
  }, [mp4, at, motion]);
  useEffect(() => () => pauseVideo("hero"), []);
  useEffect(() => {
    if (active && inView) resumeVideo("hero");
    else pauseVideo("hero");
  }, [active, inView, mp4]);

  useGSAP(
    () => {
      const el = root.current;
      const layer = deck.current;
      if (!motion || !el || !layer) return;
      const x = gsap.quickTo(layer, "rotationY", { duration: 1, ease: "power3.out" });
      const y = gsap.quickTo(layer, "rotationX", { duration: 1, ease: "power3.out" });
      let r: DOMRect | null = null;
      const move = (e: PointerEvent) => {
        r ??= el.getBoundingClientRect();
        x(((e.clientX - r.left) / r.width - 0.5) * 9);
        y(((e.clientY - r.top) / r.height - 0.5) * -7);
      };
      const leave = () => {
        r = null;
        x(0);
        y(0);
      };
      el.addEventListener("pointermove", move, { passive: true });
      el.addEventListener("pointerleave", leave);
      return () => {
        el.removeEventListener("pointermove", move);
        el.removeEventListener("pointerleave", leave);
        gsap.set(layer, { clearProps: "transform" });
      };
    },
    { dependencies: [motion] },
  );

  useGSAP(
    () => {
      if (!motion) return;
      gsap.from(".hero-title > span", { yPercent: 108, duration: 0.9, ease: "expo.out" });
      gsap.from(".hero-in", { y: 14, opacity: 0, duration: 0.75, ease: "expo.out", stagger: 0.055, delay: 0.08, clearProps: "transform,opacity" });
    },
    { scope: copy, dependencies: [p?.id, motion] },
  );

  const running = !paused && active && inView && count > 1;
  useEffect(() => {
    if (!running) return;
    const t = window.setTimeout(() => setI((n) => (n + 1) % count), ROTATE_MS);
    return () => window.clearTimeout(t);
  }, [i, running, count]);

  if (!p) return null;
  const oses = osesOf(p);
  const show = () => {
    leaveFrom(p.id, faces.current[at]);
    open(p.id);
  };

  return (
    <section ref={root} aria-label="New on zsync" className="relative" onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)}>
      <div className="relative grid min-h-[352px] grid-cols-[minmax(0,1fr)_minmax(0,1.12fr)] items-center gap-10 max-[1080px]:grid-cols-1 max-[1080px]:gap-0">
        <div ref={copy} key={p.id} className="relative flex flex-col items-start">
          <div className="hero-in label">
            <span className="text-accent">New on zsync</span>
            {p.category && <span>, {p.category.toLowerCase()}</span>}
          </div>
          <h1 className="hero-title display mt-2 max-w-full overflow-hidden pb-1.5 text-[clamp(38px,4.6vw,62px)] leading-[1.02] break-words">
            <span className="block">{p.title}</span>
          </h1>
          <p className="hero-in mt-2 line-clamp-3 max-w-[44ch] text-[16px] leading-[1.55] text-ink-2">{summary(p)}</p>
          <div className="hero-in mt-5 flex w-full max-w-[420px] items-center gap-2">
            <Action p={p} lib={lib} job={jobs[p.id]} big />
            <button className="btn lg quiet" onClick={show}>
              Details
            </button>
          </div>
          <div className="hero-in mt-4 text-[12.5px] text-ink-3">
            {p.version && <span className="font-mono text-[12px]">v{p.version}</span>}
            {oses.length > 0 && (
              <span>
                {p.version ? "  for " : "For "}
                {oses.map((o) => OS_LABEL[o]).join(", ")}
              </span>
            )}
          </div>
        </div>

        <div className="relative max-[1080px]:hidden">
          <StageSlot pose="discover" active={active} className="absolute top-1/2 left-[-6%] aspect-square w-[61%] -translate-y-[57%]" />
          <div className="deck ml-auto aspect-[16/9] w-[80%] translate-x-[-5%] translate-y-7">
            <div ref={deck} className="absolute inset-0 [transform-style:preserve-3d]">
              {items.map((it, n) => {
                const place = (n - at + count) % count;
                return (
                  <div key={it.id} className="slab" style={slabStyle(place, count, motion)}>
                    <div
                      ref={(el) => {
                        faces.current[n] = el;
                      }}
                      className="slab-face cursor-pointer"
                      onClick={show}
                    >
                      {it.video?.poster && <Picture src={it.video.poster} width={1280} eager className="absolute inset-0" />}
                    </div>
                    <div className="slab-shade rounded-[inherit] transition-opacity duration-700" style={{ opacity: place === 0 ? 0 : place === 1 ? 0.42 : 0.68, pointerEvents: "none" }} />
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {count > 1 && (
        <div className="relative mt-7 grid gap-3" style={{ gridTemplateColumns: `repeat(${count}, minmax(0, 1fr))` }}>
          {items.map((it, n) => (
            <button key={it.id} className="group/tick pt-2 text-left" aria-current={n === at} onClick={() => setI(n)}>
              <span className="relative block h-[2px] overflow-hidden rounded-full bg-ink/12">
                <i
                  key={`${n}-${i}`}
                  className={`absolute inset-0 origin-left bg-ink ${n === at ? "" : "scale-x-0"}`}
                  style={n === at && motion ? { animation: `hero-tick ${ROTATE_MS}ms linear both`, animationPlayState: running ? "running" : "paused" } : undefined}
                />
              </span>
              <span className={`mt-2 block truncate text-[12.5px] transition-colors ${n === at ? "font-medium text-ink" : "text-ink-3 group-hover/tick:text-ink-2"}`}>{it.title}</span>
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
