import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { api, ago, Artifact, bytes, canPlayVideo, installable, Job, kindLabel, Library, Os, OS_LABEL, osesOf, Project, SELF_ID, summary } from "../api";
import { Action } from "../components/Action";
import { gsap, useEffectsLevel, useGSAP } from "../effects";
import { Toggle } from "../components/Controls";
import { Icon } from "../components/Icon";
import { BuildPanel } from "../components/BuildPanel";
import { WhatsNew } from "../components/WhatsNew";
import { About, Facts, sentences } from "../components/About";
import { Star } from "./Browse";
import { Media, Plate } from "../components/Media";
import { categoryObj, Obj } from "../components/Obj";
import { Picture } from "../components/Picture";
import { arriveAt, leaveFrom } from "../components/morph";
import { OsIcon } from "../components/OsIcon";
import { hideVideo, showVideo } from "../components/videoPool";
import { untilPainted } from "../perf";
import { isActive } from "../state";
import { fail, menu } from "../components/Overlays";
import { METHOD, projectMenu, uninstall } from "../components/projectMenu";

function FileRow({ a, p, lib, busy }: { a: Artifact; p: Project; lib: Library; busy: boolean }) {
  const canInstall = a.os === lib.host.os && installable(a.kind, lib.host.os) && !(p.id === SELF_ID && p.installed?.present);
  const recommended = a.url === p.recommended;
  return (
    <div className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-ink/3">
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[13.5px] font-semibold">{kindLabel(a.kind)}</span>
          {a.arch && <span className="tag">{a.arch}</span>}
          {recommended && <span className="tag here">Best for this computer</span>}
          {a.sha256 && (
            <span className="tag" title={`SHA-256 ${a.sha256}\nChecked after the download.`}>
              <Icon name="shield" className="!h-3 !w-3" /> Checksum
            </span>
          )}
        </div>
        <div className="selectable mt-0.5 truncate font-mono text-[11.5px] text-ink-3" title={a.url}>
          {a.filename}
          {a.size ? ` · ${bytes(a.size)}` : ""}
        </div>
      </div>
      <button
        className="btn sm"
        disabled={busy}
        onClick={() => api.install(p.id, a.url).catch(fail)}
      >
        <Icon name="download" />
        {canInstall ? (p.installed?.present ? "Reinstall" : "Install") : "Download"}
      </button>
    </div>
  );
}

function Player({ p }: { p: Project }) {
  const [play, setPlay] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const v = p.video;
  useLayoutEffect(() => {
    const el = box.current;
    if (!play || !v || !canPlayVideo || !el) return;
    showVideo("detail", el, v.mp4, { controls: true });
    return () => hideVideo("detail", el);
  }, [play, v]);

  if (!v) {
    return (
      <div className="aspect-video">
        <Plate p={p} turnWith=".aspect-video" />
      </div>
    );
  }
  return (
    <div className="relative aspect-video w-full overflow-hidden bg-black">
      <button className="group absolute inset-0 block" onClick={() => canPlayVideo && setPlay(true)} disabled={play} aria-label={`Play the ${p.title} video`}>
        {v.poster && <Picture src={v.poster} width={1280} eager className="transition-transform duration-700 group-hover:scale-[1.03]" />}
        {!play &&
          (canPlayVideo ? (
            <span className="absolute bottom-4 left-4 flex h-10 items-center gap-2.5 rounded-[8px] bg-[#0e1013]/92 pr-4 pl-3.5 text-[13.5px] font-medium text-white shadow-[0_0_0_1px_rgb(255_255_255/.16),0_16px_30px_-12px_rgb(0_0_0/.8)] transition-transform duration-300 ease-[var(--out)] group-hover:-translate-y-0.5">
              <Icon name="play" filled className="!h-3.5 !w-3.5" /> Watch it work
              {v.duration && (
                <span className="font-mono text-[11.5px] text-white/60">
                  {Math.floor(v.duration / 60)}:{String(v.duration % 60).padStart(2, "0")}
                </span>
              )}
            </span>
          ) : (
            <span className="absolute right-3 bottom-3 rounded-ctl bg-black/80 px-2.5 py-1 text-[12px] text-white/85">
              Video needs GStreamer plugins (see Settings)
            </span>
          ))}
      </button>
      <div ref={box} className={play ? "absolute inset-0" : "hidden"} />
    </div>
  );
}

function Related({ p, lib, open }: { p: Project; lib: Library; open: (id: string) => void }) {
  const list = lib.projects
    .filter((o) => o.id !== p.id && !o.retired && o.category === p.category)
    .sort((a, b) => Number(!!b.recommended) - Number(!!a.recommended) || (b.added ?? "").localeCompare(a.added ?? ""))
    .slice(0, 3);
  if (!list.length) return null;
  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-[17px] font-semibold">More in {p.category}</h2>
      <div className="grid gap-3 sm:grid-cols-3">
        {list.map((o) => (
          <button
            key={o.id}
            className="tool"
            onClick={(e) => {
              leaveFrom(o.id, e.currentTarget.querySelector(".media"));
              open(o.id);
            }}
          >
            <Media p={o} className="aspect-video w-full" turnWith=".tool" />
            <span className="block px-3.5 pt-2.5 pb-3">
              <span className="block truncate text-[14px] font-semibold">{o.title}</span>
              <span className="mt-0.5 line-clamp-2 text-[12.5px] leading-[1.45] text-ink-3">{summary(o)}</span>
            </span>
          </button>
        ))}
      </div>
    </section>
  );
}

export function ProjectPage({
  p,
  lib,
  job,
  back,
  open,
  pickCategory,
  clearJob,
  fav,
  toggleFav,
}: {
  p: Project;
  lib: Library;
  job?: Job;
  back: () => void;
  open: (id: string) => void;
  pickCategory: (c: string | null) => void;
  clearJob: (id: string) => void;
  fav: boolean;
  toggleFav: () => void;
}) {
  const busy = isActive(job);
  const byOs = new Map<Os, Artifact[]>();
  for (const a of p.artifacts) byOs.set(a.os, [...(byOs.get(a.os) ?? []), a]);
  const oses = osesOf(p).sort((a, b) => Number(b === lib.host.os) - Number(a === lib.host.os));
  const inst = p.installed;
  const source = p.links.find((l) => l.url.includes("github.com"));
  const rec = p.artifacts.find((a) => a.url === p.recommended);
  const lead = sentences(p.description)[0] ?? "";
  const [rest, setRest] = useState(false);
  useEffect(() => untilPainted(`detail ${p.id}`), [p.id]);
  useEffect(() => {
    let b = 0;
    const a = requestAnimationFrame(() => {
      b = requestAnimationFrame(() => setRest(true));
    });
    return () => {
      cancelAnimationFrame(a);
      cancelAnimationFrame(b);
    };
  }, []);

  const { motion } = useEffectsLevel();
  const shot = useRef<HTMLDivElement>(null);
  const info = useRef<HTMLDivElement>(null);
  const entered = useRef(false);
  useLayoutEffect(() => {
    const el = shot.current;
    const born = performance.now();
    if (motion && !entered.current) {
      entered.current = true;
      queueMicrotask(() => {
        if (el && !arriveAt(p.id, el)) gsap.from(el, { y: 16, opacity: 0, duration: 0.6, ease: "expo.out", clearProps: "transform,opacity" });
      });
    }
    return () => {
      if (performance.now() - born > 120) leaveFrom(`back:${p.id}`, el);
    };
  }, []);
  useGSAP(
    () => {
      if (motion) gsap.from(info.current!.children, { y: 14, opacity: 0, duration: 0.65, ease: "expo.out", stagger: 0.045, delay: 0.06, clearProps: "transform,opacity" });
    },
    { dependencies: [], scope: info },
  );

  return (
    <div className="page-root relative min-h-full" onContextMenu={(e) => menu(e, projectMenu(p, lib, job, { fav, toggleFav }))}>
      <div className="relative mx-auto flex max-w-[1200px] flex-col gap-9 px-8 pt-5 pb-14">
        <button className="btn sm quiet -ml-2 self-start" onClick={back} aria-label="Back" aria-keyshortcuts="Escape">
          <Icon name="back" /> Back
          <span className="kbd" aria-hidden>
            Esc
          </span>
        </button>

        <div className="-mt-3 grid items-center gap-10 lg:grid-cols-[1.32fr_1fr]">
          <div ref={shot} className="relative overflow-hidden rounded-big bg-card shadow-[0_0_0_1px_var(--line-2),var(--shadow)]">
            <Player p={p} />
          </div>

          <div ref={info} className="flex min-w-0 flex-col items-start">
            {p.category && (
              <button className="group/cat -my-2 -ml-2.5 flex items-center gap-1 rounded-ctl pr-3 text-[13px] text-ink-2 hover:text-ink" onClick={() => pickCategory(p.category)} title={`Show ${p.category}`}>
                <Obj name={categoryObj(p.category)} size={54} turnWith="button" />
                {p.category}
              </button>
            )}
            <h1 className={`display max-w-full pb-1 leading-[1.04] break-words ${p.title.length > 13 ? "text-[36px]" : "text-[48px]"}`}>{p.title}</h1>
            <p className="selectable mt-2 max-w-[46ch] text-[15.5px] leading-[1.55] text-ink-2">{lead}</p>
            <div className="mt-4 flex flex-wrap items-center gap-x-3.5 gap-y-1.5 text-[12.5px] text-ink-2">
              {p.version && <span className="font-mono text-[12px]">v{p.version}</span>}
              {oses.map((o) => (
                <span key={o} className="flex items-center gap-1.5">
                  <OsIcon os={o} here={o === lib.host.os} size={13} /> {OS_LABEL[o]}
                </span>
              ))}
              {p.retired && <span className="tag">Retired</span>}
            </div>

            <div className="mt-6 flex w-full flex-wrap items-center gap-2">
              <Action p={p} lib={lib} job={job} big />
              {p.url && (rec || p.installed?.present || p.artifacts.some((a) => a.os === lib.host.os)) && (
                <button className="btn lg icon" title="Website" aria-label="Website" onClick={() => api.openUrl(p.url!).catch(fail)}>
                  <Icon name="globe" />
                </button>
              )}
              {source && (
                <button className="btn lg icon" title="Source code" aria-label="Source code" onClick={() => api.openUrl(source.url).catch(fail)}>
                  <Icon name="code" />
                </button>
              )}
              <span className="btn lg icon !p-0">
                <Star on={fav} toggle={toggleFav} className="!h-full !w-full" />
              </span>
            </div>
            {rec && !inst?.present && !busy && (
              <div className="mt-3 max-w-full truncate font-mono text-[11.5px] text-ink-3" title={rec.filename}>
                {rec.filename}
                {rec.size ? `  ${bytes(rec.size)}` : ""}
              </div>
            )}

            {inst && (
              <div className="well mt-5 flex w-full flex-col gap-2.5 p-3.5 text-[13px]">
                {inst.present ? (
                  <>
                    <div className="flex items-start gap-2.5">
                      <Icon name="check" className="mt-[2px] text-accent" />
                      <span className="min-w-0 flex-1">
                        {inst.external ? "On this computer" : "Installed"}
                        {inst.version ? `, version ${inst.version}` : ""}
                        <span className="block text-ink-3">{inst.external ? `Installed outside the launcher (${inst.external})` : `${METHOD[inst.method] ?? inst.method}${inst.installedAt > 0 ? `, ${ago(inst.installedAt)}` : ""}`}</span>
                      </span>
                    </div>
                    {!inst.external && (
                      <div className="flex flex-wrap items-center gap-2 border-t border-line pt-3">
                        <label className="flex cursor-pointer items-center gap-2.5 text-ink-2">
                          <Toggle on={inst.desktopShortcut} onChange={(v) => api.setDesktopShortcut(p.id, v).catch(fail)} label="Desktop shortcut" />
                          Desktop shortcut
                        </label>
                        <button className="btn sm danger ml-auto" disabled={busy} onClick={() => uninstall(p)}>
                          <Icon name="trash" /> Uninstall
                        </button>
                      </div>
                    )}
                  </>
                ) : (
                  <div className="flex items-center gap-2.5">
                    <Icon name="warn" className="text-warn" />
                    Removed outside the launcher.
                    <button className="btn sm ml-auto" onClick={() => api.forget(p.id).catch(fail)}>
                      Forget it
                    </button>
                  </div>
                )}
              </div>
            )}

            {job?.phase === "failed" && (
              <div role="alert" className="mt-4 flex w-full items-start gap-2.5 rounded-mid border border-bad/35 bg-bad/7 px-3.5 py-3 text-[13px]">
                <Icon name="warn" className="mt-0.5 shrink-0 text-bad" />
                <div className="selectable min-w-0 flex-1 break-words">
                  <div>{job.error}</div>
                  {job.hint && <div className="mt-0.5 text-ink-2">{job.hint}</div>}
                </div>
                <button className="shrink-0 text-ink-3 hover:text-ink" title="Dismiss" aria-label="Dismiss" onClick={() => clearJob(p.id)}>
                  <Icon name="x" />
                </button>
              </div>
            )}
            {job?.phase === "cancelled" && <div className="mt-3 text-[13px] text-ink-3">Stopped. Install again to continue where it left off.</div>}
          </div>
        </div>

        {rest ? (
          <div className="page grid items-start gap-x-10 gap-y-9 lg:grid-cols-[minmax(0,1fr)_280px]">
            <div className="flex min-w-0 flex-col gap-9">
              <About p={p} />
              <WhatsNew notes={p.releaseNotes} version={p.version} released={p.released} />

              <section className="flex flex-col gap-3">
                <div className="flex items-baseline gap-3">
                  <h2 className="text-[17px] font-semibold">Downloads</h2>
                  <span className="text-[12.5px] text-ink-3">Checked {ago(p.crawledAt)}</span>
                </div>
                {p.artifacts.length === 0 ? (
                  <p className="text-ink-2">{p.crawledAt ? "No downloadable files were found. This one is a web tool or source only." : "Looking for downloads…"}</p>
                ) : (
                  <div className="card divide-y divide-line overflow-hidden">
                    {oses.map((o) => (
                      <div key={o}>
                        <div className="flex items-center gap-2 border-b border-line bg-bg-2 px-4 py-2 text-[12.5px] font-medium text-ink-2">
                          <OsIcon os={o} here={o === lib.host.os} size={13} /> {OS_LABEL[o]}
                          {o === lib.host.os && <span className="text-accent">This computer</span>}
                        </div>
                        <div className="divide-y divide-line">
                          {byOs.get(o)!.map((a) => (
                            <FileRow key={a.url} a={a} p={p} lib={lib} busy={busy} />
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              <BuildPanel p={p} lib={lib} job={job} />
              <Related p={p} lib={lib} open={open} />
            </div>
            <Facts p={p} lib={lib} />
          </div>
        ) : (
          <div className="skeleton h-48 rounded-big opacity-30" />
        )}
      </div>
    </div>
  );
}
