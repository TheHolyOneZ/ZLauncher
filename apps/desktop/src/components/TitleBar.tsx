import { useEffect, useState } from "react";
import { AdminStatus, Os, SelfUpdate } from "../api";
import { Icon } from "./Icon";
import { Mark } from "./Mark";

type Win = {
  minimize: () => Promise<void>;
  toggleMaximize: () => Promise<void>;
  close: () => Promise<void>;
  isMaximized: () => Promise<boolean>;
  onResized: (f: () => void) => Promise<() => void>;
  startResizeDragging: (d: Dir) => Promise<void>;
};
type Dir = "North" | "South" | "East" | "West" | "NorthEast" | "NorthWest" | "SouthEast" | "SouthWest";

const inTauri = "__TAURI_INTERNALS__" in window;
let winPromise: Promise<Win | null> | null = null;
function win(): Promise<Win | null> {
  winPromise ??= inTauri ? import("@tauri-apps/api/window").then((m) => m.getCurrentWindow() as unknown as Win) : Promise.resolve(null);
  return winPromise;
}

function useMaximized(): boolean {
  const [max, setMax] = useState(false);
  useEffect(() => {
    let off: (() => void) | undefined;
    win().then(async (w) => {
      if (!w) return;
      setMax(await w.isMaximized());
      off = await w.onResized(() => {
        w.isMaximized().then(setMax);
      });
    });
    return () => off?.();
  }, []);
  return max;
}

function WinButton({ label, onClick, danger = false, children }: { label: string; onClick: () => void; danger?: boolean; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className={`grid h-[28px] w-[38px] place-items-center rounded-[5px] text-ink-3 transition-colors duration-150 ${
        danger ? "hover:bg-bad-solid hover:text-white" : "hover:bg-ink/7 hover:text-ink"
      }`}
    >
      <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" aria-hidden>
        {children}
      </svg>
    </button>
  );
}

export function TitleBar({
  os,
  where,
  admin,
  onAdmin,
  update,
  onUpdate,
}: {
  os: Os;
  where: string[];
  admin: AdminStatus | null;
  onAdmin: () => void;
  update: SelfUpdate | null;
  onUpdate: () => void;
}) {
  const max = useMaximized();
  const mac = os === "macos";
  const waiting = update?.state === "installing" || update?.state === "waiting";
  return (
    <header data-tauri-drag-region className="rail relative z-30 flex h-10 shrink-0 items-center border-b border-line select-none">
      <div data-tauri-drag-region className={`flex h-full w-[236px] shrink-0 items-center gap-2.5 ${mac ? "pl-[84px]" : "pl-[17px]"}`}>
        <Mark size={17} className="pointer-events-none" />
        <span data-tauri-drag-region className="wide text-[13.5px] font-[640] tracking-[-.015em]">
          ZLauncher
        </span>
      </div>
      <nav data-tauri-drag-region aria-label="Where you are" className="flex min-w-0 flex-1 items-center gap-1.5 px-7 text-[12.5px] text-ink-3">
        {where.map((w, i) => (
          <span key={i} data-tauri-drag-region className="flex min-w-0 items-center gap-1.5">
            {i > 0 && <span className="pointer-events-none text-line-2">/</span>}
            <span data-tauri-drag-region className={`truncate ${i === where.length - 1 ? "text-ink-2" : ""}`}>
              {w}
            </span>
          </span>
        ))}
      </nav>
      {update && (
        <button
          className="mr-1.5 flex h-[25px] items-center gap-1.5 rounded-[5px] bg-hi px-2.5 text-[12px] font-medium text-accent transition-colors hover:bg-accent/20"
          title={update.state === "ready" && update.canInstall ? `ZLauncher ${update.version} is downloaded. Click to restart into it.` : `ZLauncher ${update.version} is out`}
          onClick={onUpdate}
          disabled={waiting}
        >
          <Icon name={update.state === "downloading" || waiting ? "refresh" : "up"} className={`!h-3 !w-3 ${update.state === "downloading" || waiting ? "spin" : ""}`} />
          {waiting ? "Updating…" : update.state === "ready" && update.canInstall ? "Restart to update" : update.state === "downloading" ? `Update ${update.total ? Math.round((update.done / update.total) * 100) : 0}%` : `${update.version} available`}
        </button>
      )}
      {admin?.supported && (
        <button
          className={`mr-1.5 flex h-[25px] items-center gap-1.5 rounded-[5px] px-2.5 text-[12px] font-medium transition-colors ${admin.unlocked ? "bg-hi text-accent hover:bg-accent/20" : "text-ink-3 hover:bg-ink/5 hover:text-ink"}`}
          title={admin.unlocked ? "Administrator rights are unlocked for this session. Click to lock." : "Unlock administrator rights for this session"}
          onClick={onAdmin}
        >
          <Icon name="lock" className="!h-3 !w-3" />
          {admin.unlocked ? "Unlocked" : "Locked"}
        </button>
      )}
      {!mac && (
        <div className="flex items-center gap-0.5 pr-1.5">
          <WinButton label="Minimize" onClick={() => win().then((w) => w?.minimize())}>
            <path d="M2.5 6h7" />
          </WinButton>
          <WinButton label={max ? "Restore" : "Maximize"} onClick={() => win().then((w) => w?.toggleMaximize())}>
            {max ? (
              <>
                <rect x="2.5" y="4" width="5.5" height="5.5" rx="1" />
                <path d="M4.5 4V3a.5.5 0 0 1 .5-.5h4a.5.5 0 0 1 .5.5v4a.5.5 0 0 1-.5.5H8" />
              </>
            ) : (
              <rect x="2.5" y="2.5" width="7" height="7" rx="1.2" />
            )}
          </WinButton>
          <WinButton label="Close" danger onClick={() => win().then((w) => w?.close())}>
            <path d="M3 3l6 6M9 3l-6 6" />
          </WinButton>
        </div>
      )}
    </header>
  );
}

export function ResizeEdges() {
  const max = useMaximized();
  if (!inTauri || max) return null;
  const edge = (dir: Dir, cls: string, cursor: string) => (
    <div
      key={dir}
      className={`fixed z-[100] ${cls}`}
      style={{ cursor }}
      onMouseDown={(e) => {
        if (e.button === 0) {
          e.preventDefault();
          win().then((w) => w?.startResizeDragging(dir));
        }
      }}
    />
  );
  return (
    <>
      {edge("North", "top-0 right-3 left-3 h-[5px]", "ns-resize")}
      {edge("South", "right-3 bottom-0 left-3 h-[5px]", "ns-resize")}
      {edge("West", "top-3 bottom-3 left-0 w-[5px]", "ew-resize")}
      {edge("East", "top-3 right-0 bottom-3 w-[5px]", "ew-resize")}
      {edge("NorthWest", "top-0 left-0 h-3 w-3", "nwse-resize")}
      {edge("NorthEast", "top-0 right-0 h-3 w-3", "nesw-resize")}
      {edge("SouthWest", "bottom-0 left-0 h-3 w-3", "nesw-resize")}
      {edge("SouthEast", "right-0 bottom-0 h-3 w-3", "nwse-resize")}
    </>
  );
}

export function useSystemFrame(on: boolean, os: Os) {
  useEffect(() => {
    if (os === "macos") return;
    win().then((w) => (w as unknown as { setDecorations?: (b: boolean) => Promise<void> } | null)?.setDecorations?.(on));
  }, [on, os]);
}
