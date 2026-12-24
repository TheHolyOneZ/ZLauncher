import { Fragment, useLayoutEffect, useMemo, useRef } from "react";
import { canPlayVideo, Project } from "../api";
import { categoryObj, Obj } from "./Obj";
import { Picture } from "./Picture";
import { hideVideo, showVideo } from "./videoPool";

function pose(id: string): number {
  let h = 7;
  for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return 1 + ((h ^ (h >>> 7)) % 19);
}

export function Plate({ p, turnWith }: { p: Project; turnWith?: string }) {
  const parts = useMemo(() => p.title.split(/(?<=[a-z])(?=[A-Z])|(?<=[A-Z])(?=[A-Z][a-z])|(?<=[-\s])/), [p.title]);
  const longest = Math.max(...parts.map((w) => w.length));
  const size = longest > 11 || p.title.length > 20 ? "l" : longest > 6 || p.title.length > 13 ? "m" : "s";
  return (
    <div className="plate">
      <Obj name={categoryObj(p.category)} rest={pose(p.id)} turnWith={turnWith} className="plate-obj" />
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

export function Media({ p, playing = false, className = "", turnWith }: { p: Project; playing?: boolean; className?: string; turnWith?: string }) {
  const v = p.video;
  const box = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const el = box.current;
    if (!playing || !v || !canPlayVideo || !el) return;
    showVideo("card", el, v.mp4);
    return () => hideVideo("card", el);
  }, [playing, v, v?.mp4]);

  return (
    <div ref={box} className={`media relative overflow-hidden bg-bg-2 ${className}`}>
      {v?.poster ? <Picture src={v.poster} /> : <Plate p={p} turnWith={turnWith} />}
    </div>
  );
}
