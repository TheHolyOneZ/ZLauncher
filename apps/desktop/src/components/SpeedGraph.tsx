import { useId, useMemo } from "react";
import { rate } from "../api";
import type { SpeedHistory } from "../state";

const W = 600;

function smooth(pts: [number, number][]): string {
  let d = `M${pts[0][0].toFixed(1)},${pts[0][1].toFixed(1)}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const [x0, y0] = pts[i - 1] ?? pts[i];
    const [x1, y1] = pts[i];
    const [x2, y2] = pts[i + 1];
    const [x3, y3] = pts[i + 2] ?? pts[i + 1];
    d += ` C${[x1 + (x2 - x0) / 6, y1 + (y2 - y0) / 6, x2 - (x3 - x1) / 6, y2 - (y3 - y1) / 6, x2, y2].map((n) => n.toFixed(1)).join(",")}`;
  }
  return d;
}

function niceTop(max: number): number {
  const unit = 1 << 20;
  const steps = [0.25, 0.5, 1, 2, 5, 10, 20, 50, 100, 200, 500, 1000];
  return (steps.find((s) => s * unit >= max * 1.08) ?? max / unit) * unit;
}

export function SpeedGraph({ history, height = 120, compact = false }: { history?: SpeedHistory; height?: number; compact?: boolean }) {
  const id = useId().replace(/:/g, "");
  const samples = history?.samples;
  const plot = useMemo(() => {
    if (!samples || samples.length < 2) return null;
    const soft = samples.map((_, i) => {
      const w = samples.slice(Math.max(0, i - 2), i + 1);
      return w.reduce((a, b) => a + b, 0) / w.length;
    });
    const top = niceTop(soft.reduce((a, b) => Math.max(a, b), 1));
    const pts = soft.map((v, i): [number, number] => [(i / (soft.length - 1)) * W, height - 1 - (v / top) * (height - 4)]);
    const line = smooth(pts);
    return { top, line, area: `${line} L${W},${height} L0,${height} Z`, last: pts[pts.length - 1][1] };
  }, [samples, height]);

  if (!plot) return <div className="skeleton w-full rounded-ctl opacity-40" style={{ height }} />;
  return (
    <div className="relative w-full" style={{ height }} role={compact ? undefined : "img"} aria-label={compact ? undefined : "Download speed over time"}>
      <svg viewBox={`0 0 ${W} ${height}`} preserveAspectRatio="none" className="absolute inset-0 h-full w-full" aria-hidden>
        <defs>
          <linearGradient id={`fill-${id}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--accent)" stopOpacity=".26" />
            <stop offset="100%" stopColor="var(--accent)" stopOpacity="0" />
          </linearGradient>
        </defs>
        {!compact && [0.02, 0.5, 0.99].map((f) => <line key={f} x1="0" x2={W} y1={height * f} y2={height * f} stroke="var(--line)" vectorEffect="non-scaling-stroke" />)}
        <path d={plot.area} fill={`url(#fill-${id})`} />
        <path d={plot.line} fill="none" stroke="var(--accent)" strokeWidth={compact ? 1.5 : 2} vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
      </svg>
      {!compact && (
        <>
          <span className="absolute right-0 h-2 w-2 translate-x-1/2 -translate-y-1/2 rounded-full bg-accent shadow-[0_0_0_3px_var(--card)]" style={{ top: plot.last }} />
          <span className="absolute top-[6px] left-0 font-mono text-[10.5px] text-ink-3">{rate(plot.top)}</span>
          <span className="absolute left-0 -translate-y-[-4px] font-mono text-[10.5px] text-ink-3" style={{ top: height / 2 }}>
            {rate(plot.top / 2)}
          </span>
        </>
      )}
    </div>
  );
}
