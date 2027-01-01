import { CSSProperties, Fragment, useLayoutEffect, useMemo, useRef, useState } from "react";
import { canPlayVideo, Project } from "../api";
import { categorySign, Sign } from "./Sign";
import { Picture } from "./Picture";
import { hideVideo, showVideo } from "./videoPool";

const CUTS = [38, 47, 56, 65];

function cut(id: string): string {
  let h = 7;
  for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return `${CUTS[(h ^ (h >>> 7)) % CUTS.length]}%`;
}

export function Plate({ p }: { p: Project }) {
  const parts = useMemo(() => p.title.split(/(?<=[a-z])(?=[A-Z])|(?<=[A-Z])(?=[A-Z][a-z])|(?<=[-\s])/), [p.title]);
  const longest = Math.max(...parts.map((w) => w.length));
  const size = longest > 11 || p.title.length > 20 ? "l" : longest > 6 || p.title.length > 13 ? "m" : "s";
  return (
    <div className="plate" style={{ "--cut": cut(p.id) } as CSSProperties}>
      <Sign name={categorySign(p.category)} className="plate-sign" />
      <span className={`plate-name ${size}`}>
        {parts.map((w, i) => (
          <Fragment key={i}>
            {i > 0 && <wbr />}
            {w}
          </Fragment>
        ))}
      </span>
    </div>
  );
}

export function Media({ p, playing = false, className = "" }: { p: Project; playing?: boolean; className?: string }) {
  const v = p.video;
  const box = useRef<HTMLDivElement>(null);
  const [missing, setMissing] = useState<string | null>(null);

  useLayoutEffect(() => {
    const el = box.current;
    if (!playing || !v || !canPlayVideo || !el) return;
    showVideo("card", el, v.mp4);
    return () => hideVideo("card", el);
  }, [playing, v, v?.mp4]);

  return (
    <div ref={box} className={`media relative overflow-hidden bg-bg-2 ${className}`}>
      {v?.poster && missing !== v.poster ? <Picture src={v.poster} onMissing={() => setMissing(v.poster)} /> : <Plate p={p} />}
    </div>
  );
}
