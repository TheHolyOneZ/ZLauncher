import { KeyboardEvent, memo, MouseEvent, PointerEvent, ReactNode, startTransition, useDeferredValue, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Flip, gsap, useEffectsLevel } from "../effects";
import { Job, Library, Os, OS_LABEL, osesOf, Project, Settings, summary } from "../api";
import { Action } from "../components/Action";
import { Segmented, Select } from "../components/Controls";
import { Hero } from "../components/Hero";
import { Icon } from "../components/Icon";
import { Media } from "../components/Media";
import { OsIcon } from "../components/OsIcon";
import { hideVideo } from "../components/videoPool";
import { untilPainted } from "../perf";
import { menu } from "../components/Overlays";
import { projectMenu } from "../components/projectMenu";
import { categorySign, Sign, SignName } from "../components/Sign";
import { leaveFrom, returnTo } from "../components/morph";

export type OsFilter = "all" | "here" | Os;

export interface Filters {
  q: string;
  os: OsFilter;
  cat: string | null;
  retired: boolean;
  fav: boolean;
}

export type Sort = "newest" | "name" | "here";

export function Star({ on, toggle, className = "" }: { on: boolean; toggle: () => void; className?: string }) {
  return (
    <button
      className={`grid h-[29px] w-[29px] place-items-center rounded-[5px] transition-colors ${on ? "text-accent" : "text-ink-3 hover:text-ink"} ${className}`}
      title={on ? "Remove from favorites" : "Add to favorites"}
      aria-label={on ? "Remove from favorites" : "Add to favorites"}
      aria-pressed={on}
      onClick={(e) => {
        e.stopPropagation();
        toggle();
      }}
    >
      <Icon name="star" filled={on} className="!h-[17px] !w-[17px]" />
    </button>
  );
}

function sameCard(a: CardProps, b: CardProps): boolean {
  const pa = a.p,
    pb = b.p;
  return (
    pa.id === pb.id &&
    pa.title === pb.title &&
    pa.retired === pb.retired &&
    pa.version === pb.version &&
    pa.recommended === pb.recommended &&
    pa.crawledAt === pb.crawledAt &&
    pa.video?.poster === pb.video?.poster &&
    pa.installed?.version === pb.installed?.version &&
    pa.installed?.update === pb.installed?.update &&
    pa.installed?.present === pb.installed?.present &&
    pa.artifacts.length === pb.artifacts.length &&
    a.lib.host.os === b.lib.host.os &&
    a.job === b.job &&
    a.hover === b.hover &&
    a.fav === b.fav &&
    a.view === b.view &&
    a.onOpen === b.onOpen &&
    a.onFav === b.onFav
  );
}

interface CardProps {
  p: Project;
  lib: Library;
  job?: Job;
  hover: boolean;
  onOpen: (id: string) => void;
  fav: boolean;
  onFav: (id: string) => void;
  view: Settings["view"];
}

const HOVER_INTENT_MS = 420;

const FIRST_CARDS = 12;

let lit: { card: HTMLElement; x: number; y: number } | null = null;
let lighting = 0;

function shine() {
  lighting = 0;
  if (!lit) return;
  const { card, x, y } = lit;
  const r = card.getBoundingClientRect();
  card.style.setProperty("--mx", `${Math.round(x - r.left)}px`);
  card.style.setProperty("--my", `${Math.round(y - r.top)}px`);
}

function light(e: PointerEvent<HTMLElement>) {
  const card = e.target instanceof Element ? e.target.closest<HTMLElement>(".tool") : null;
  lit = card && { card, x: e.clientX, y: e.clientY };
  if (lit) lighting ||= requestAnimationFrame(shine);
}

const Card = memo(function Card({ p, lib, job, hover, onOpen, fav, onFav, view }: CardProps) {
  const [over, setOver] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const open = () => {
    leaveFrom(p.id, root.current?.querySelector(".media"));
    onOpen(p.id);
  };
  const toggleFav = () => onFav(p.id);
  const oses = osesOf(p);
  const shared = {
    ref: root,
    role: "button",
    tabIndex: 0,
    "aria-label": `${p.title}. ${summary(p)}`,
    onClick: open,
    onKeyDown: (e: KeyboardEvent) => {
      if (e.target !== e.currentTarget || (e.key !== "Enter" && e.key !== " ")) return;
      e.preventDefault();
      open();
    },
    onContextMenu: (e: MouseEvent) => menu(e, projectMenu(p, lib, job, { open, fav, toggleFav })),
  };
  const systems = oses.map((o) => <OsIcon key={o} os={o} here={o === lib.host.os} size={13} />);

  if (view === "list") {
    return (
      <div {...shared} data-item className="line-row group outline-none">
        <Media p={p} className="aspect-video rounded-xs" />
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h3 className="truncate text-[14px] font-semibold">{p.title}</h3>
            {p.retired && <span className="tag">Retired</span>}
          </div>
          <div className="truncate text-[12px] text-ink-3">{p.category}</div>
        </div>
        <p className="line-clamp-2 text-[12.5px] leading-[1.45] text-ink-2">{summary(p)}</p>
        <span className="count truncate">{p.version ?? ""}</span>
        <div className="flex items-center gap-1.5">{systems}</div>
        <div className="flex min-w-0 items-center justify-end gap-1">
          <Action p={p} lib={lib} job={job} compact />
          <Star on={fav} toggle={toggleFav} className={fav ? "" : "opacity-0 group-hover:opacity-100 focus-visible:opacity-100"} />
        </div>
      </div>
    );
  }

  return (
    <div
      {...shared}
      data-item
      className="tool group cursor-pointer outline-none"
      onMouseEnter={() => {
        window.clearTimeout(timer.current);
        if (hover && p.video) timer.current = window.setTimeout(() => setOver(true), HOVER_INTENT_MS);
      }}
      onMouseLeave={() => {
        window.clearTimeout(timer.current);
        setOver(false);
      }}
    >
      <Media p={p} playing={hover && over} className="aspect-[16/9]" />
      <div className="flex flex-1 flex-col px-4 pt-3 pb-3.5">
        <div className="flex h-[22px] items-center gap-2">
          <h3 className="truncate text-[15.5px] font-semibold">{p.title}</h3>
          {p.version && <span className="count shrink-0">{p.version}</span>}
          {p.retired && <span className="tag ml-auto shrink-0">Retired</span>}
        </div>
        <p className="mt-1 line-clamp-2 min-h-[40px] text-[13px] leading-[1.5] text-ink-2">{summary(p)}</p>
        <div className="mt-3 flex h-[30px] items-center gap-2">
          <Action p={p} lib={lib} job={job} compact />
          <span className="ml-auto flex shrink-0 items-center gap-1.5">{systems}</span>
          <Star on={fav} toggle={toggleFav} className="-mr-1.5 shrink-0" />
        </div>
      </div>
    </div>
  );
}, sameCard);

function Spinner() {
  return <Icon name="refresh" className="spin ml-2.5 !h-4 !w-4 text-ink-3" />;
}

function SkeletonCard() {
  return (
    <div className="card overflow-hidden">
      <div className="skeleton aspect-[16/9]" />
      <div className="flex flex-col gap-2 p-4">
        <div className="skeleton h-4 w-1/2 rounded-xs" />
        <div className="skeleton h-3 w-full rounded-xs" />
        <div className="skeleton h-3 w-3/4 rounded-xs" />
      </div>
    </div>
  );
}

function Empty({ sign, title, children }: { sign?: SignName; title: string; children: ReactNode }) {
  return (
    <div className="page flex flex-col items-center py-10 text-center">
      {sign && <Sign name={sign} size={80} />}
      <h2 className="mt-5 text-[18px] font-semibold">{title}</h2>
      <div className="mt-1 flex max-w-[44ch] flex-col items-center gap-4 text-ink-2">{children}</div>
    </div>
  );
}

function step(e: KeyboardEvent<HTMLElement>) {
  const move = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowDown: [0, 1], ArrowUp: [0, -1] }[e.key];
  const from = e.target instanceof HTMLElement && e.target.hasAttribute("data-item") ? e.target : null;
  if (!move || !from) return;
  const a = from.getBoundingClientRect();
  const [dx, dy] = move;
  let best: HTMLElement | null = null;
  let least = Infinity;
  for (const el of e.currentTarget.querySelectorAll<HTMLElement>("[data-item]")) {
    if (el === from || !el.offsetParent) continue;
    const b = el.getBoundingClientRect();
    const x = b.left + b.width / 2 - (a.left + a.width / 2);
    const y = b.top + b.height / 2 - (a.top + a.height / 2);
    if (dx ? x * dx <= 4 || Math.abs(y) > 20 : y * dy <= 4) continue;
    const far = dx ? Math.abs(x) : Math.abs(y) * 4 + Math.abs(x);
    if (far < least) {
      least = far;
      best = el;
    }
  }
  if (!best) return;
  e.preventDefault();
  best.focus({ preventScroll: true });
  best.scrollIntoView({ block: "nearest", behavior: "smooth" });
}

export function filterProjects(lib: Library, f: Filters, favorites: string[] = [], sort: Sort = "newest"): Project[] {
  const words = f.q.toLowerCase().split(/\s+/).filter(Boolean);
  const order: Record<Sort, (a: Project, b: Project) => number> = {
    newest: (a, b) => (b.added ?? "").localeCompare(a.added ?? ""),
    name: (a, b) => a.title.localeCompare(b.title, undefined, { sensitivity: "base" }),
    here: (a, b) => Number(!!b.recommended) - Number(!!a.recommended) || (b.added ?? "").localeCompare(a.added ?? ""),
  };
  return lib.projects
    .filter((p) => !f.fav || favorites.includes(p.id))
    .filter((p) => f.retired || !p.retired || words.length > 0 || f.fav)
    .filter((p) => !f.cat || p.category === f.cat || p.categories.includes(f.cat))
    .filter((p) => {
      if (f.os === "all") return true;
      if (f.os === "here") return !!p.recommended;
      return p.artifacts.some((a) => a.os === f.os);
    })
    .filter((p) => {
      const hay = `${p.title} ${p.description} ${p.category ?? ""} ${p.categories.join(" ")}`.toLowerCase();
      return words.every((w) => hay.includes(w));
    })
    .sort(order[sort]);
}

export function Browse({
  active,
  lib,
  jobs,
  hover,
  filters,
  setFilters,
  open,
  favorites,
  toggleFav,
  sort,
  setSort,
  view: wantedView,
  setView,
  categories,
}: {
  active: boolean;
  lib: Library;
  jobs: Record<string, Job>;
  hover: boolean;
  filters: Filters;
  setFilters: (f: Filters) => void;
  open: (id: string) => void;
  favorites: string[];
  toggleFav: (id: string) => void;
  sort: Sort;
  setSort: (s: Sort) => void;
  view: Settings["view"];
  setView: (v: Settings["view"]) => void;
  categories: [string, number][];
}) {
  const { motion, level } = useEffectsLevel();
  const grid = useRef<HTMLDivElement>(null);
  const view = useDeferredValue(filters);
  const layout = useDeferredValue(wantedView);
  const viewSort = useDeferredValue(sort);
  const updating = view !== filters || viewSort !== sort || layout !== wantedView;
  const shown = useMemo(() => filterProjects(lib, view, favorites, viewSort), [lib, view, favorites, viewSort]);
  const position = useMemo(() => new Map(shown.map((p, i) => [p.id, i])), [shown]);
  useEffect(() => {
    if (!active) hideVideo("card");
    untilPainted(active ? "discover shown" : "discover hidden");
  }, [active]);
  useLayoutEffect(() => {
    if (!active || !motion) return;
    queueMicrotask(() => returnTo((id) => grid.current?.querySelector<HTMLElement>(`[data-cell="${CSS.escape(id)}"] .media`) ?? null));
  }, [active]);
  const searching = view.q.trim() !== "" || view.cat !== null || view.os !== "all" || view.fav;
  const featured = useMemo(
    () => [...lib.projects].filter((p) => p.video && !p.retired).sort((a, b) => (b.added ?? "").localeCompare(a.added ?? "")).slice(0, 6),
    [lib.projects],
  );
  const firstCrawl = lib.crawling !== null && lib.projects.every((p) => p.crawledAt === null);
  const set = (patch: Partial<Filters>) => setFilters({ ...filters, ...patch });

  const [allCards, setAllCards] = useState(false);
  useEffect(() => {
    const t = window.setTimeout(() => startTransition(() => setAllCards(true)), 60);
    return () => window.clearTimeout(t);
  }, []);
  const flipFrom = useRef<Flip.FlipState | null>(null);
  const cells = () => (grid.current ? [...grid.current.querySelectorAll<HTMLElement>(":scope > [data-cell]")] : []);

  const flipHero = useRef(false);
  const onScreen = (cs: HTMLElement[]) => {
    const h = window.innerHeight;
    return cs.filter((c) => {
      if (c.hidden) return false;
      const r = c.getBoundingClientRect();
      return r.bottom > -120 && r.top < h + 120;
    });
  };

  useLayoutEffect(() => {
    if (!motion || !active || !grid.current) return;
    const all = cells();
    const moving = all.filter((c) => c.style.transform || c.style.opacity);
    if (moving.length) {
      gsap.killTweensOf(moving);
      gsap.set(moving, { clearProps: "transform,opacity" });
    }
    flipHero.current = !searching;
    flipFrom.current = Flip.getState(onScreen(all));
  }, [filters, sort]);

  useLayoutEffect(() => {
    if (updating) return;
    const from = flipFrom.current;
    flipFrom.current = null;
    if (!from || !motion) return;
    const now = onScreen(cells());
    if (flipHero.current !== !searching) return;
    Flip.from(from, {
      targets: now,
      duration: 0.45,
      ease: "power3.out",
      simple: true,
      prune: true,
      onEnter: (els) => gsap.fromTo(els, { opacity: 0, scale: 0.96 }, { opacity: 1, scale: 1, duration: 0.35, ease: "power3.out", stagger: 0.02, clearProps: "transform,opacity" }),
    });
  }, [shown, updating]);

  const here = lib.host.os === "macos" ? "Mac" : "PC";
  const osChoices: { value: OsFilter; label: string }[] = [
    { value: "all", label: "All" },
    { value: "here", label: `This ${here}` },
    ...(["windows", "linux", "macos", "android"] as Os[]).map((o) => ({ value: o, label: OS_LABEL[o] })),
  ];
  const heading = filters.fav ? "Favorites" : (filters.cat ?? (filters.q ? `“${filters.q}”` : "All tools"));
  const many = `${shown.length} ${shown.length === 1 ? "tool" : "tools"}`;
  const note = filters.fav ? "The tools you starred." : filters.cat && filters.q ? `${many} matching “${filters.q}”` : filters.q ? `${many} with a matching name, description or category` : many;
  const titled = filters.fav || filters.cat !== null || filters.q.trim() !== "";
  const clear = () => setFilters({ q: "", os: "all", cat: null, retired: false, fav: false });

  return (
    <div className="page relative mx-auto flex max-w-[1360px] flex-col gap-6 px-8 pt-7 pb-12">
      {!searching && featured.length > 0 && <Hero items={featured} lib={lib} jobs={jobs} open={open} active={active} />}

      {!searching && (
        <div className="shelf relative mt-2 max-[1080px]:!hidden" role="group" aria-label="Categories">
          {categories.slice(0, 7).map(([c, n]) => (
            <button key={c} aria-pressed={false} onClick={() => set({ cat: c, fav: false })}>
              <span className="flex items-start justify-between">
                <Sign name={categorySign(c)} size={36} />
                <span className="count">{n}</span>
              </span>
              <span className="text-[13px] leading-[1.3] font-medium">{c}</span>
            </button>
          ))}
        </div>
      )}

      {titled && (
        <header key={`${filters.fav}-${filters.cat ?? ""}`} className="relative flex items-center gap-5">
          <Sign name={filters.fav ? "favorites" : filters.cat ? categorySign(filters.cat) : "search"} size={64} />
          <div className="min-w-0 flex-1">
            <h1 className="display truncate pb-0.5 text-[36px] leading-[1.1]">{heading}</h1>
            <p className="mt-1 text-[15px] text-ink-2">
              {note}
              {updating && <Spinner />}
            </p>
          </div>
          <button className="btn sm" onClick={clear}>
            Show everything <span className="kbd">Esc</span>
          </button>
        </header>
      )}

      <div className={`relative flex flex-wrap items-center gap-x-4 gap-y-3 ${titled ? "" : "mt-3"}`}>
        {!titled && (
          <h2 className="wide text-[20px] font-semibold">
            All tools <span className="count ml-1 align-middle !text-[12px]">{shown.length}</span>
            {updating && <Spinner />}
          </h2>
        )}
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <Segmented label="System" value={filters.os} options={osChoices} onChange={(os) => set({ os })} />
          <Select
            size="sm"
            label="Sort"
            className="w-[158px]"
            value={sort}
            onChange={setSort}
            options={[
              { value: "newest", label: "Newest first" },
              { value: "name", label: "A to Z" },
              { value: "here", label: "Installable first" },
            ]}
          />
          <Segmented
            label="Layout"
            value={wantedView}
            onChange={setView}
            options={[
              { value: "grid", label: "", title: "Cards", icon: <Icon name="grid" className="!h-3.5 !w-3.5" /> },
              { value: "list", label: "", title: "List", icon: <Icon name="rows" className="!h-3.5 !w-3.5" /> },
            ]}
          />
        </div>
      </div>

      {firstCrawl ? (
        <div className="grid gap-4 [grid-template-columns:repeat(auto-fill,minmax(280px,1fr))]">
          {Array.from({ length: 8 }, (_, n) => (
            <SkeletonCard key={n} />
          ))}
        </div>
      ) : shown.length === 0 && view.fav ? (
        <Empty title="No favorites yet">
          <p>Press the star on any tool to keep it here.</p>
        </Empty>
      ) : shown.length === 0 && !updating ? (
        <Empty sign={titled ? undefined : "search"} title="No tool matches that">
          <p>Try fewer words, or look on every system.</p>
          <button className="btn" onClick={clear}>
            Clear search and filters
          </button>
        </Empty>
      ) : null}
      {!firstCrawl && (
        <div
          ref={grid}
          className={`relative transition-opacity duration-150 ${layout === "list" ? "card flex flex-col overflow-hidden [&>:last-child_.line-row]:border-b-0" : "grid gap-4 [grid-template-columns:repeat(auto-fill,minmax(280px,1fr))]"} ${updating ? "opacity-60" : ""}`}
          hidden={shown.length === 0}
          onPointerMove={level === "off" || layout === "list" ? undefined : light}
          onKeyDown={step}
        >
          {lib.projects.map((p) => {
            const at = position.get(p.id);
            if (!allCards && (at === undefined || at >= FIRST_CARDS)) return null;
            return (
              <div key={p.id} data-cell={p.id} hidden={at === undefined} style={{ order: at }} className={layout === "list" ? "" : "flex flex-col [&>*]:flex-1"}>
                <Card p={p} lib={lib} job={jobs[p.id]} hover={hover} onOpen={open} fav={favorites.includes(p.id)} onFav={toggleFav} view={layout} />
              </div>
            );
          })}
        </div>
      )}

      {!filters.retired && lib.projects.some((p) => p.retired) && !searching && (
        <button className="btn quiet sm self-center" onClick={() => set({ retired: true })}>
          Show retired tools too
        </button>
      )}
    </div>
  );
}
