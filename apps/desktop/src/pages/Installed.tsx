import { ReactNode, useMemo, useState } from "react";
import { api, ago, Job, Library, Project } from "../api";
import { Action } from "../components/Action";
import { Icon } from "../components/Icon";
import { Media } from "../components/Media";
import { leaveFrom } from "../components/morph";
import { Num } from "../components/Num";
import { Obj } from "../components/Obj";
import { isActive } from "../state";
import { fail, menu } from "../components/Overlays";
import { METHOD, projectMenu, uninstall, updateAll } from "../components/projectMenu";
import { Notes } from "../components/WhatsNew";

const FILTER_FROM = 7;

function Row({ p, lib, job, open }: { p: Project; lib: Library; job?: Job; open: (id: string) => void }) {
  const i = p.installed!;
  const [notes, setNotes] = useState(false);
  const show = (el: Element | null) => {
    leaveFrom(p.id, el?.closest("[data-row]")?.querySelector(".media"));
    open(p.id);
  };
  return (
    <div data-row onContextMenu={(e) => menu(e, projectMenu(p, lib, job, { open: () => open(p.id) }))}>
      <div className="group flex items-center gap-4 py-3 pr-4 pl-3 transition-colors hover:bg-ink/3">
        <button className="w-[112px] shrink-0 max-[900px]:w-[84px] overflow-hidden rounded-ctl shadow-[0_0_0_1px_var(--line)]" aria-label={`Show ${p.title}`} onClick={(e) => show(e.currentTarget)}>
          <Media p={p} className="aspect-video" turnWith="[data-row]" />
        </button>
        <div className="min-w-0 flex-1">
          <button className="block max-w-full truncate text-left text-[15px] font-semibold hover:text-accent" onClick={(e) => show(e.currentTarget)}>
            {p.title}
          </button>
          <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[12.5px] text-ink-3">
            {i.update ? (
              <span className="flex items-center gap-1.5 font-mono text-[12px]">
                {i.version ?? "?"}
                <Icon name="back" className="!h-3 !w-3 rotate-180" />
                <span className="font-medium text-accent">{i.update}</span>
              </span>
            ) : (
              i.version && <span className="font-mono text-[12px] text-ink-2">{i.version}</span>
            )}
            <span>{i.external ? `From ${i.external}` : (METHOD[i.method] ?? i.method)}</span>
            {!i.external && i.installedAt > 0 && <span className="max-[900px]:hidden">{ago(i.installedAt)}</span>}
            {i.update && p.releaseNotes && (
              <button className="flex items-center gap-1 text-ink-2 hover:text-ink" aria-expanded={notes} onClick={() => setNotes(!notes)}>
                What changes
                <Icon name="down" className={`!h-3 !w-3 transition-transform ${notes ? "rotate-180" : ""}`} />
              </button>
            )}
          </div>
          {!i.present && <div className="mt-0.5 text-[12.5px] text-warn">Removed outside the launcher.</div>}
        </div>
        <div className={`flex items-center gap-1.5 ${isActive(job) ? "w-[300px] shrink" : "shrink-0"}`}>
          {i.present ? (
            <>
              <Action p={p} lib={lib} job={job} compact />
              {i.update && !isActive(job) && (
                <button className="btn sm icon" onClick={() => api.launch(p.id).catch(fail)} title="Open" aria-label={`Open ${p.title}`}>
                  <Icon name="play" />
                </button>
              )}
              {!isActive(job) && !i.external && (
                <>
                  <button
                    className={`btn sm icon quiet max-[900px]:!hidden ${i.desktopShortcut ? "!text-accent" : ""}`}
                    title={i.desktopShortcut ? "Remove the desktop shortcut" : "Add a desktop shortcut"}
                    aria-label={i.desktopShortcut ? "Remove the desktop shortcut" : "Add a desktop shortcut"}
                    aria-pressed={i.desktopShortcut}
                    onClick={() => api.setDesktopShortcut(p.id, !i.desktopShortcut).catch(fail)}
                  >
                    <Icon name="monitor" />
                  </button>
                  <button className="btn sm icon quiet danger max-[900px]:!hidden" title="Uninstall" aria-label={`Uninstall ${p.title}`} onClick={() => uninstall(p)}>
                    <Icon name="trash" />
                  </button>
                </>
              )}
            </>
          ) : (
            <button className="btn sm" onClick={() => api.forget(p.id).catch(fail)}>
              Forget
            </button>
          )}
        </div>
      </div>
      {notes && p.releaseNotes && (
        <div className="page selectable border-t border-line bg-bg-2 px-5 py-4 text-[13.5px] leading-[1.6] text-ink-2">
          <Notes text={p.releaseNotes} />
        </div>
      )}
    </div>
  );
}

function Group({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-2.5">
      <div className="flex items-baseline gap-2.5">
        <h2 className="text-[15px] font-semibold">{title}</h2>
        {note && <span className="text-[12.5px] text-ink-3">{note}</span>}
      </div>
      <div className="card divide-y divide-line overflow-hidden">{children}</div>
    </section>
  );
}

export function Installed({ lib, jobs, open, discover }: { lib: Library; jobs: Record<string, Job>; open: (id: string) => void; discover: () => void }) {
  const [q, setQ] = useState("");
  const all = useMemo(() => lib.projects.filter((p) => p.installed).sort((a, b) => a.title.localeCompare(b.title, undefined, { sensitivity: "base" })), [lib.projects]);
  const mine = q.trim() ? all.filter((p) => `${p.title} ${p.category ?? ""}`.toLowerCase().includes(q.trim().toLowerCase())) : all;
  const present = all.filter((p) => p.installed!.present);
  const waiting = present.filter((p) => p.installed!.update);
  const updates = mine.filter((p) => p.installed!.present && p.installed!.update);
  const gone = mine.filter((p) => !p.installed!.present);
  const ours = mine.filter((p) => p.installed!.present && !p.installed!.external && !p.installed!.update);
  const found = mine.filter((p) => p.installed!.present && p.installed!.external && !p.installed!.update);
  const runnable = waiting.filter((p) => !isActive(jobs[p.id]));

  if (all.length === 0) {
    return (
      <div className="page flex min-h-full flex-col items-center justify-center px-8 pb-16 text-center">
        <Obj name="library" size={256} intro />
        <h1 className="display mt-1 text-[28px]">Nothing installed yet</h1>
        <p className="mt-2 max-w-[46ch] text-[15px] text-ink-2">Install a tool and it shows up here. Tools you already had on this computer are found on their own.</p>
        <button className="btn go lg mt-6" onClick={discover}>
          Look through the tools
        </button>
      </div>
    );
  }

  const row = (p: Project) => <Row key={p.id} p={p} lib={lib} job={jobs[p.id]} open={open} />;
  return (
    <div className="page relative mx-auto flex max-w-[1080px] flex-col gap-8 px-8 pt-6 pb-14">
      <header className="flex items-center gap-6">
        <div className="min-w-0 flex-1">
          <h1 className="display text-[40px] leading-[1.1]">Library</h1>
          <p className="mt-2 text-[15px] text-ink-2">
            <Num value={present.length} className="font-semibold text-ink" /> {present.length === 1 ? "tool" : "tools"} on this computer.{" "}
            {waiting.length > 0 ? (
              <>
                <Num value={waiting.length} className="font-semibold text-accent" /> {waiting.length === 1 ? "has" : "have"} an update.
              </>
            ) : (
              "Everything is up to date."
            )}
          </p>
          <div className="mt-5 flex flex-wrap items-center gap-2">
            {runnable.length > 0 && (
              <button className="btn upd" onClick={() => void updateAll(runnable)}>
                <Icon name="up" /> {runnable.length === 1 ? `Update ${runnable[0].title}` : `Update all ${runnable.length}`}
              </button>
            )}
            <button className="btn" disabled={!!lib.crawling} onClick={() => api.refresh(true)}>
              <Icon name="refresh" className={lib.crawling ? "spin" : ""} /> {lib.crawling ? `Checking ${lib.crawling[0]} of ${lib.crawling[1]}` : "Check for updates"}
            </button>
            {all.length >= FILTER_FROM && <input className="input w-[220px]" placeholder="Filter your tools" aria-label="Filter your tools" value={q} onChange={(e) => setQ(e.target.value)} />}
          </div>
        </div>
        <Obj name={waiting.length ? "update" : "library"} size={200} intro turnWith="header" className="-my-3 max-[860px]:hidden" />
      </header>

      {updates.length > 0 && <Group title="Updates">{updates.map(row)}</Group>}
      {ours.length > 0 && <Group title="Installed with ZLauncher">{ours.map(row)}</Group>}
      {found.length > 0 && (
        <Group title="Found on this computer" note="Installed before or by hand. Updates still show up here.">
          {found.map(row)}
        </Group>
      )}
      {gone.length > 0 && <Group title="No longer here">{gone.map(row)}</Group>}
      {mine.length === 0 && <p className="text-ink-2">None of your tools match “{q}”.</p>}
    </div>
  );
}
