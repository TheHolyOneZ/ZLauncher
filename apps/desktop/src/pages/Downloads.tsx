import { useEffect, useRef, useState } from "react";
import { api, bytes, eta, Job, rate } from "../api";
import { Progress } from "../components/Action";
import { Icon } from "../components/Icon";
import { Sign } from "../components/Sign";
import { StageSlot } from "../components/stage/StageSlot";
import { SpeedGraph } from "../components/SpeedGraph";
import { canStop, isActive, outcome, phaseLabel, retry, SpeedHistory } from "../state";
import { fail, menu, MenuItem } from "../components/Overlays";
import { copy } from "../components/projectMenu";

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex min-w-0 flex-col">
      <dt className="text-[12px] text-ink-3">{label}</dt>
      <dd className="m-0 truncate text-[15px] font-semibold tabular-nums">{value}</dd>
    </div>
  );
}

function LogView({ lines }: { lines: string[] }) {
  const ref = useRef<HTMLPreElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [lines.length]);
  return (
    <pre ref={ref} className="well selectable scroll max-h-56 overflow-x-auto p-3 font-mono text-[11.5px] leading-[1.6] text-ink-2">
      {lines.slice(-200).join("\n")}
    </pre>
  );
}

function Current({ j, history, open }: { j: Job; history?: SpeedHistory; open: (id: string) => void }) {
  const [log, setLog] = useState(false);
  const downloading = j.phase === "downloading";
  const known = downloading && !!j.total;
  const part = known ? Math.min(1, j.done / j.total!) : 0;
  const left = downloading ? eta(j.done, j.total, j.speed, false) : null;
  return (
    <section className="card relative grid overflow-hidden !bg-transparent md:grid-cols-[minmax(0,1fr)_minmax(240px,34%)]" aria-label={`${phaseLabel(j)} ${j.title}`}>
      <div className="relative z-10 flex min-w-0 flex-col bg-card p-6 md:border-r md:border-line">
        <div className="flex items-start gap-4">
          <div className="min-w-0 flex-1">
            <div className="text-[13px] font-medium text-accent">{phaseLabel(j)}</div>
            <button className="wide mt-0.5 block max-w-full truncate text-left text-[25px] leading-tight font-semibold tracking-[-.02em] hover:text-accent" onClick={() => open(j.projectId)}>
              {j.title}
            </button>
            <div className="mt-1 truncate font-mono text-[11.5px] text-ink-3">{j.filename}</div>
          </div>
          {canStop(j) && (
            <button className="btn sm shrink-0" onClick={() => void api.cancel(j.projectId)}>
              <Icon name="stop" /> Stop
            </button>
          )}
        </div>

        {downloading ? (
          <div className="mt-6 flex flex-1 flex-col gap-5">
            <SpeedGraph history={history} height={148} />
            <dl className="m-0 mt-auto grid grid-cols-[1fr_1fr_1.7fr_1fr] gap-4">
              <Stat label="Speed" value={rate(j.speed)} />
              <Stat label="Fastest" value={history?.peak ? rate(history.peak) : "–"} />
              <Stat label="Downloaded" value={`${bytes(j.done) || "0 B"}${j.total ? ` of ${bytes(j.total)}` : ""}`} />
              <Stat label="Time left" value={left ?? "–"} />
            </dl>
            {j.step && <div className="truncate text-[12.5px] text-ink-2">{j.step}</div>}
          </div>
        ) : (
          <div className="mt-6 flex flex-col gap-3">
            <Progress job={j} />
            {j.log.length > 0 && (
              <>
                <button className="btn sm quiet -ml-2.5 self-start" aria-expanded={log} onClick={() => setLog(!log)}>
                  {log ? "Hide" : "Show"} the log, {j.log.length} {j.log.length === 1 ? "line" : "lines"}
                </button>
                {log && <LogView lines={j.log} />}
              </>
            )}
          </div>
        )}
      </div>
      <div className="relative grid min-h-[330px] place-items-center max-md:hidden">
        <StageSlot pose="downloads" progress={known ? part : null} working={!known} className="absolute inset-x-4 top-3 bottom-16" />
        <div className="absolute bottom-5 text-center">
          {known ? (
            <span className="wide text-[34px] leading-none font-semibold tracking-[-.03em] tabular-nums">
              {Math.floor(part * 100)}
              <span className="text-[20px] text-ink-3">%</span>
            </span>
          ) : (
            <span className="text-[13px] text-ink-2">{j.phase === "building" ? "Compiling" : j.phase === "queued" ? "Waiting its turn" : "Working"}</span>
          )}
        </div>
      </div>
    </section>
  );
}

function Running({ j, history }: { j: Job; history?: SpeedHistory }) {
  const known = j.phase === "downloading" && !!j.total;
  return (
    <div className="flex items-center gap-4 px-4 py-3">
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline gap-2">
          <span className="shrink-0 font-semibold">{j.title}</span>
          <span className="truncate text-[12.5px] text-ink-3">{j.step ?? phaseLabel(j)}</span>
        </div>
        <div className={`bar mt-2 ${known ? "" : "indet"}`}>
          <i style={known ? { transform: `scaleX(${Math.min(1, j.done / j.total!)})` } : undefined} />
        </div>
      </div>
      {j.phase === "downloading" && (
        <>
          <div className="w-28">
            <SpeedGraph history={history} height={30} compact />
          </div>
          <div className="w-24 text-right font-mono text-[12px] text-ink-2">
            {rate(j.speed)}
            <div className="text-[11px] text-ink-3">{eta(j.done, j.total, j.speed) ?? ""}</div>
          </div>
        </>
      )}
      {canStop(j) && (
        <button className="btn sm icon quiet" title="Stop" aria-label={`Stop ${j.title}`} onClick={() => void api.cancel(j.projectId)}>
          <Icon name="x" />
        </button>
      )}
    </div>
  );
}

function Finished({ j, clear, open }: { j: Job; clear: () => void; open: (id: string) => void }) {
  const [log, setLog] = useState(false);
  const failed = j.phase === "failed";
  const again = () => void retry(j).catch(fail);
  const items: MenuItem[] = [
    ...(j.phase === "done" ? [] : [{ label: failed ? "Try again" : "Resume", icon: "refresh", run: again }]),
    { label: "Show tool", icon: "info", run: () => open(j.projectId) },
    ...(j.savedTo ? [{ label: "Show in folder", icon: "folder", run: () => api.reveal(j.savedTo!).catch(fail) }, { label: "Copy file path", icon: "copy", run: () => copy(j.savedTo!) }] : []),
    ...(j.log.length ? [{ label: "Copy details", icon: "list", run: () => copy(j.log.join("\n")) }] : []),
    "-" as const,
    { label: "Remove from the list", icon: "x", run: clear },
  ];
  return (
    <div className="flex flex-col gap-2 py-2.5 pr-3 pl-4" onContextMenu={(e) => menu(e, items)}>
      <div className="flex items-center gap-3">
        <Icon name={failed ? "warn" : j.phase === "done" ? "check" : "stop"} className={failed ? "text-bad" : j.phase === "done" ? "text-accent" : "text-ink-3"} />
        <div className="min-w-0 flex-1">
          <div className="truncate font-semibold">{j.title}</div>
          <div className="truncate text-[12.5px] text-ink-3">
            {failed ? j.error : j.savedTo ? `Saved to ${j.savedTo}` : j.phase === "done" ? outcome(j) : "Stopped. It continues where it left off."}
          </div>
        </div>
        {j.phase !== "done" && (
          <button className="btn sm" onClick={again}>
            <Icon name="refresh" /> {failed ? "Try again" : "Resume"}
          </button>
        )}
        {j.savedTo && (
          <button className="btn sm" onClick={() => api.reveal(j.savedTo!).catch(fail)}>
            <Icon name="folder" /> Show
          </button>
        )}
        {j.log.length > 0 && (
          <button className="btn sm" onClick={() => setLog(!log)}>
            {log ? "Hide log" : "Log"}
          </button>
        )}
        <button className="btn sm icon quiet" title="Remove from the list" aria-label="Remove from the list" onClick={clear}>
          <Icon name="x" />
        </button>
      </div>
      {failed && j.hint && <div className="pl-7 text-[12.5px] text-ink-3">{j.hint}</div>}
      {log && <LogView lines={j.log} />}
    </div>
  );
}

export function Downloads({
  jobs,
  history,
  clear,
  open,
  discover,
}: {
  jobs: Record<string, Job>;
  history: Record<string, SpeedHistory>;
  clear: (id: string) => void;
  open: (id: string) => void;
  discover: () => void;
}) {
  const list = Object.values(jobs);
  const active = list.filter(isActive);
  const current = active.find((j) => j.phase === "downloading") ?? active[0];
  const others = active.filter((j) => j !== current);
  const done = list.filter((j) => !isActive(j));
  const total = active.filter((j) => j.phase === "downloading").reduce((n, j) => n + j.speed, 0);

  if (list.length === 0) {
    return (
      <div className="page flex min-h-full flex-col items-center justify-center px-8 pb-16 text-center">
        <Sign name="download" size={96} />
        <h1 className="display mt-7 text-[28px]">Nothing is downloading</h1>
        <p className="mt-2 max-w-[46ch] text-[15px] text-ink-2">Installs, updates and builds run here, with their speed and their log.</p>
        <button className="btn lg mt-6" onClick={discover}>
          Look through the tools
        </button>
      </div>
    );
  }

  return (
    <div className="relative mx-auto flex max-w-[1080px] flex-col gap-7 px-8 pt-6 pb-14">
      <header className="page">
        <h1 className="display text-[40px] leading-[1.1]">Downloads</h1>
        <p className="mt-2 text-[15px] text-ink-2">{active.length > 0 ? `${active.length} running${total > 0 ? ` at ${rate(total)}` : ""}.` : "Nothing is running."}</p>
      </header>
      {current && <Current key={current.projectId} j={current} history={history[current.projectId]} open={open} />}
      {others.length > 0 && (
        <div className="card divide-y divide-line overflow-hidden">
          {others.map((j) => (
            <Running key={j.projectId} j={j} history={history[j.projectId]} />
          ))}
        </div>
      )}
      {done.length > 0 && (
        <section className="page flex flex-col gap-2.5">
          <div className="flex items-center justify-between">
            <h2 className="text-[15px] font-semibold">Finished</h2>
            <button className="btn sm quiet" onClick={() => done.forEach((j) => clear(j.projectId))}>
              Clear all
            </button>
          </div>
          <div className="card divide-y divide-line overflow-hidden">
            {done.map((j) => (
              <Finished key={j.projectId} j={j} clear={() => clear(j.projectId)} open={open} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
