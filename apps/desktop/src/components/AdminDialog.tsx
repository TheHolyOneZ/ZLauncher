import { useEffect, useRef, useState } from "react";
import { api } from "../api";
import { Toggle } from "./Controls";
import { Icon } from "./Icon";
import { Obj } from "./Obj";

export function AdminDialog({
  askOnStart,
  setAskOnStart,
  done,
}: {
  askOnStart: boolean;
  setAskOnStart: (v: boolean) => void;
  done: (unlocked: boolean) => void;
}) {
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const doneRef = useRef(done);
  doneRef.current = done;

  useEffect(() => {
    input.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        doneRef.current(false);
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, []);

  const unlock = async () => {
    if (!password || busy) return;
    setBusy(true);
    setError(null);
    try {
      await api.adminUnlock(password);
      setPassword("");
      done(true);
    } catch (e) {
      setError(String(e));
      setPassword("");
      input.current?.focus();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="scrim fixed inset-0 z-[91] grid place-items-center p-6" onMouseDown={(e) => e.target === e.currentTarget && done(false)}>
      <div role="dialog" aria-modal="true" aria-labelledby="admin-title" className="dialog w-full max-w-[540px] overflow-hidden">
        <div className="p-7 pb-6">
          <div className="flex items-center gap-4">
            <div className="min-w-0 flex-1">
              <h2 id="admin-title" className="wide text-[23px] leading-[1.2] font-semibold tracking-[-.02em]">
                Allow installs for this session?
              </h2>
              <p className="mt-2 text-[14px] leading-[1.6] text-ink-2">Your Linux installs apps through its package manager, and that needs administrator rights. Enter your password once and the launcher won't ask again until you close it.</p>
            </div>
            <Obj name="security" size={148} intro className="-my-4 -mr-3" />
          </div>
          <ul className="mt-5 flex flex-col gap-2 text-[13px] leading-[1.5] text-ink-2">
            {[
              "Your password goes straight to sudo. The launcher never stores it or sends it anywhere.",
              "It is only used for installs and removals you start.",
              "It ends when you close the launcher, or earlier with the lock in the title bar.",
              "AppImages never need it. Skip this and you get the system prompt each time instead.",
            ].map((text) => (
              <li key={text} className="flex gap-2.5">
                <Icon name="check" className="mt-[3px] !h-[14px] !w-[14px] text-ink-3" />
                <span>{text}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="flex flex-col gap-3 border-t border-line bg-bg-2 px-7 py-5">
          <div className="flex gap-2">
            <input
              ref={input}
              type="password"
              className="input flex-1"
              placeholder="Your password"
              aria-label="Your password"
              autoComplete="current-password"
              value={password}
              disabled={busy}
              onChange={(e) => setPassword(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && unlock()}
            />
            <button className="btn go" disabled={!password || busy} onClick={unlock}>
              <Icon name={busy ? "refresh" : "lock"} className={busy ? "spin" : ""} />
              Unlock
            </button>
          </div>
          {error && <div role="alert" className="text-[13px] text-bad">{error}</div>}
          <div className="flex items-center gap-3">
            <label className="flex cursor-pointer items-center gap-2.5 text-[13px] text-ink-3">
              <Toggle on={askOnStart} onChange={setAskOnStart} label="Ask when the launcher starts" />
              Ask when the launcher starts
            </label>
            <button className="btn quiet ml-auto" onClick={() => done(false)}>
              Not now
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
