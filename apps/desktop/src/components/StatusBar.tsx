import { ago, api, eta, Job, Library, OS_LABEL, rate } from "../api";
import { isActive } from "../state";
import { Icon } from "./Icon";
import { useNow } from "./useNow";

const DOING: Partial<Record<Job["phase"], string>> = { queued: "Waiting for", building: "Building", downloading: "Downloading", installing: "Installing", removing: "Removing" };

export function StatusBar({ lib, jobs, updates, openDownloads, openLibrary, openPalette, mac }: { lib: Library; jobs: Record<string, Job>; updates: number; openDownloads: () => void; openLibrary: () => void; openPalette: () => void; mac: boolean }) {
  useNow(30_000);
  const active = Object.values(jobs).filter(isActive);
  const job = active.find((j) => j.phase === "downloading") ?? active[0];
  const pct = job?.phase === "downloading" && job.total ? Math.min(1, job.done / job.total) : null;
  const listed = lib.projects.filter((p) => !p.retired).length;
  return (
    <footer className="status relative z-30" aria-label="Status">
      {lib.crawling ? (
        <span className="cell live">
          <Icon name="refresh" className="spin text-accent" /> Checking websites
          <span className="count">
            {lib.crawling[0]}/{lib.crawling[1]}
          </span>
        </span>
      ) : lib.catalogueError ? (
        <button className="!text-warn" title={lib.catalogueError} onClick={() => api.refresh(true)}>
          <Icon name="warn" /> Offline, showing the saved list. Try again
        </button>
      ) : (
        <button title="Check every tool's website for new versions" onClick={() => api.refresh(true)}>
          <Icon name="refresh" /> Checked {ago(lib.fetchedAt)}
        </button>
      )}
      <span className="cell max-[900px]:!hidden">{listed} tools</span>
      {updates > 0 && (
        <button className="!text-accent" onClick={openLibrary}>
          <Icon name="up" /> {updates} {updates === 1 ? "update" : "updates"}
        </button>
      )}
      <span className="flex-1" />
      {job && (
        <button className="live min-w-0" onClick={openDownloads} title="Open Downloads">
          <span className="truncate">
            {DOING[job.phase]} {job.title}
          </span>
          <span className={`bar !h-[3px] w-24 ${pct === null ? "indet" : ""}`}>
            <i style={pct === null ? undefined : { transform: `scaleX(${pct})` }} />
          </span>
          {pct !== null && (
            <span className="count">
              {Math.floor(pct * 100)}% {rate(job.speed)}
              {eta(job.done, job.total, job.speed, false) ? `, ${eta(job.done, job.total, job.speed)}` : ""}
            </span>
          )}
          {active.length > 1 && <span className="count">+{active.length - 1}</span>}
        </button>
      )}
      <span className="cell max-[1000px]:!hidden">
        <Icon name="cpu" /> {lib.host.name || OS_LABEL[lib.host.os]} {lib.host.arch}
      </span>
      <button onClick={openPalette} title="Search tools and commands">
        <Icon name="command" /> Commands <span className="kbd !h-[16px] !text-[9.5px]">{mac ? "⌘K" : "Ctrl K"}</span>
      </button>
    </footer>
  );
}
