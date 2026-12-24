import { useEffect, useRef, useState } from "react";
import { Job, Phase } from "../api";
import { Icon } from "./Icon";

const SHOW_MS = 6000;

interface Toast {
  key: string;
  job: Job;
}

function message(j: Job): string {
  if (j.phase === "failed") return j.error ?? "Something went wrong.";
  if (j.savedTo) return "Downloaded. It can't be installed here, so it's in your Downloads folder.";
  if (j.step === "Removed") return "Removed.";
  return "Installed and ready.";
}

function Card({ icon, tone, title, text, open, dismiss, hold }: { icon: string; tone: string; title: string; text: string; open: () => void; dismiss: () => void; hold?: (on: boolean) => void }) {
  return (
    <div role="status" className="toast pointer-events-auto flex items-start gap-3 rounded-mid py-3 pr-2.5 pl-3.5" onMouseEnter={() => hold?.(true)} onMouseLeave={() => hold?.(false)}>
      <Icon name={icon} className={`mt-[3px] ${tone}`} />
      <button className="min-w-0 flex-1 text-left" onClick={open}>
        <span className="block truncate text-[13.5px] font-semibold">{title}</span>
        <span className="mt-0.5 line-clamp-3 text-[12.5px] leading-[1.45] text-ink-2">{text}</span>
      </button>
      <button className="grid h-6 w-6 place-items-center rounded-xs text-ink-3 hover:text-ink" title="Dismiss" aria-label="Dismiss" onClick={dismiss}>
        <Icon name="x" className="!h-3.5 !w-3.5" />
      </button>
    </div>
  );
}

export function Toasts({
  jobs,
  open,
  onDismiss,
  reply,
  openReply,
  dismissReply,
}: {
  jobs: Record<string, Job>;
  open: (id: string) => void;
  onDismiss: (j: Job) => void;
  reply: { id: string; text: string } | null;
  openReply: (id: string) => void;
  dismissReply: () => void;
}) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const seen = useRef<Record<string, Phase>>({});
  const timers = useRef(new Map<string, number>());

  const drop = (key: string) => {
    window.clearTimeout(timers.current.get(key));
    timers.current.delete(key);
    setToasts((t) => t.filter((x) => x.key !== key));
  };
  const arm = (key: string, ms: number) => {
    window.clearTimeout(timers.current.get(key));
    timers.current.set(key, window.setTimeout(() => drop(key), ms));
  };

  useEffect(() => {
    for (const j of Object.values(jobs)) {
      const before = seen.current[j.projectId];
      seen.current[j.projectId] = j.phase;
      const finished = j.phase === "done" || j.phase === "failed";
      if (finished && before && before !== j.phase) {
        const key = `${j.projectId}-${Date.now()}`;
        setToasts((t) => [...t.slice(-2), { key, job: j }]);
        arm(key, j.phase === "failed" ? SHOW_MS * 2 : SHOW_MS);
      }
    }
  }, [jobs]);

  return (
    <div className="pointer-events-none fixed right-4 bottom-10 z-[90] flex w-[340px] flex-col gap-2">
      {toasts.map(({ key, job }) => (
        <Card
          key={key}
          icon={job.phase === "failed" ? "warn" : "check"}
          tone={job.phase === "failed" ? "text-bad" : "text-accent"}
          title={job.title}
          text={message(job)}
          hold={(on) => (on ? window.clearTimeout(timers.current.get(key)) : arm(key, 2500))}
          open={() => {
            drop(key);
            open(job.projectId);
          }}
          dismiss={() => {
            drop(key);
            if (job.phase === "done") onDismiss(job);
          }}
        />
      ))}
      {reply && <Card icon="chat" tone="text-accent" title="TheHolyOneZ replied" text={reply.text} open={() => openReply(reply.id)} dismiss={dismissReply} />}
    </div>
  );
}
