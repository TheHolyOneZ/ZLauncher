import { useCallback, useEffect, useRef, useState } from "react";
import { api, Job, Library, setVideoSupport } from "./api";

const SETTLE_MS = 250;
const MAX_WAIT_MS = 1000;

export function useLibrary() {
  const [library, setLibrary] = useState<Library | null>(null);
  const [error, setError] = useState<string | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const waiting = useRef(0);
  const asked = useRef(0);
  const shown = useRef(0);

  const load = useCallback((then?: () => void) => {
    const turn = ++asked.current;
    api.library().then(
      (l) => {
        if (turn > shown.current) {
          shown.current = turn;
          setVideoSupport(l.host.video);
          setLibrary(l);
          setError(null);
        }
        then?.();
      },
      (e) => {
        setError(String(e));
        then?.();
      },
    );
  }, []);

  useEffect(() => {
    load();
    const un = api.onLibrary(() => {
      const now = performance.now();
      waiting.current ||= now;
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(
        () => {
          waiting.current = 0;
          load();
        },
        Math.min(SETTLE_MS, Math.max(0, waiting.current + MAX_WAIT_MS - now)),
      );
    });
    return () => {
      un.then((f) => f());
      window.clearTimeout(timer.current);
    };
  }, [load]);

  return { library, error, reload: load };
}

export interface SpeedHistory {
  samples: number[];
  peak: number;
  started: number;
}

const SAMPLE_MS = 400;
const MAX_SAMPLES = 600;

export function useJobs(reload: (then: () => void) => void) {
  const [jobs, setJobs] = useState<Record<string, Job>>({});
  const [history, setHistory] = useState<Record<string, SpeedHistory>>({});
  const lastSample = useRef<Record<string, number>>({});
  const newest = useRef<Record<string, Job>>({});

  useEffect(() => {
    api.jobs().then((list) => setJobs((all) => ({ ...Object.fromEntries(list.map((j) => [j.projectId, j])), ...all })));
    const un = api.onJob((j) => {
      newest.current[j.projectId] = j;
      const show = () => newest.current[j.projectId] === j && setJobs((all) => ({ ...all, [j.projectId]: j }));
      if (j.phase === "done" && j.operation !== "download") reload(show);
      else show();
      if (j.phase !== "downloading") return;
      const now = Date.now();
      if (now - (lastSample.current[j.projectId] ?? 0) < SAMPLE_MS) return;
      lastSample.current[j.projectId] = now;
      setHistory((all) => {
        const h = all[j.projectId] ?? { samples: [], peak: 0, started: now };
        let samples = [...h.samples, j.speed];
        if (samples.length > MAX_SAMPLES) samples = samples.filter((_, i) => i % 2 === 0);
        return { ...all, [j.projectId]: { samples, peak: Math.max(h.peak, j.speed), started: h.started } };
      });
    });
    return () => {
      un.then((f) => f());
    };
  }, [reload]);

  const clear = useCallback((id: string) => {
    api.clearJob(id);
    setJobs((all) => {
      const next = { ...all };
      delete next[id];
      return next;
    });
    setHistory((all) => {
      const next = { ...all };
      delete next[id];
      return next;
    });
  }, []);

  return { jobs, history, clear };
}

export const isActive = (j: Job | undefined) =>
  !!j && (j.phase === "queued" || j.phase === "building" || j.phase === "downloading" || j.phase === "installing" || j.phase === "removing");

export const canStop = (j: Job | undefined) => !!j && (j.phase === "downloading" || j.phase === "building" || (j.phase === "queued" && j.operation !== "uninstall"));

const PHASE: Record<Job["phase"], string> = {
  queued: "Waiting",
  building: "Building from source",
  downloading: "Downloading",
  installing: "Installing",
  removing: "Removing",
  done: "Done",
  failed: "Failed",
  cancelled: "Stopped",
};
export const phaseLabel = (j: Job) => (j.phase === "installing" && j.updating ? "Updating" : PHASE[j.phase]);

export function outcome(j: Job): string {
  if (j.operation === "uninstall") return "Removed";
  if (j.operation === "build") return "Built and installed";
  if (j.operation === "download" || j.savedTo) return "Downloaded";
  if (j.updating) return `Updated to ${j.version}`;
  return j.version ? `Version ${j.version} installed` : "Installed";
}

export function retry(j: Job): Promise<unknown> {
  if (j.operation === "uninstall") return api.uninstall(j.projectId);
  if (j.operation === "build") return api.build(j.projectId);
  if (j.operation === "download") return api.download(j.projectId, j.url ?? undefined);
  return api.install(j.projectId, j.url ?? undefined);
}
