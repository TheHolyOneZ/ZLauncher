import { useEffect, useState } from "react";
import { api, bytes, copyText, Library, OS_LABEL, SelfUpdate, Settings } from "../api";
import { Toggle } from "../components/Controls";
import { Icon } from "../components/Icon";
import { StageSlot } from "../components/stage/StageSlot";
import { fail } from "../components/Overlays";

export const HOMEPAGE = "https://zsync.eu/zlauncher/";
export const SITE = "https://zsync.eu/";
export const AUTHOR = "https://github.com/TheHolyOneZ";
export const SOURCE = "https://github.com/TheHolyOneZ/ZLauncher";

const inTauri = "__TAURI_INTERNALS__" in window;

function useAppVersion(): string {
  const [v, setV] = useState("0.5.0");
  useEffect(() => {
    if (inTauri) import("@tauri-apps/api/app").then((m) => m.getVersion()).then(setV, () => {});
  }, []);
  return v;
}

function LinkRow({ icon, title, note, url }: { icon: string; title: string; note: string; url: string }) {
  return (
    <button type="button" className="group flex w-full items-center gap-3.5 px-4 py-3 text-left transition-colors hover:bg-ink/3" onClick={() => api.openUrl(url).catch(fail)}>
      <Icon name={icon} className="text-ink-3 transition-colors group-hover:text-accent" />
      <span className="min-w-0 flex-1">
        <span className="block text-[14px] font-semibold">{title}</span>
        <span className="block text-[12.5px] leading-snug text-ink-3">{note}</span>
      </span>
      <span className="truncate font-mono text-[11.5px] text-ink-3 max-[900px]:hidden">{url.replace(/^https:\/\//, "").replace(/\/$/, "")}</span>
      <Icon name="external" className="!h-3.5 !w-3.5 text-ink-3" />
    </button>
  );
}

function UpdateCard({ u, auto, setAuto }: { u: SelfUpdate | null; auto: boolean; setAuto: (v: boolean) => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const st = u?.state ?? "idle";
  const found = !!u?.version && ["available", "downloading", "ready", "waiting", "installing"].includes(st);
  const run = (f: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    f()
      .catch((e) => setError(String(e)))
      .finally(() => setBusy(false));
  };
  const pct = u?.total ? Math.round((u.done / u.total) * 100) : 0;
  const shown = error && !(st === "error" && error === u?.error) ? error : null;

  return (
    <div className="card divide-y divide-line overflow-hidden">
      <div className="flex items-center gap-3.5 px-4 py-4">
        <Icon name={found ? "up" : st === "error" ? "warn" : st === "checking" ? "refresh" : "check"} className={`${st === "checking" ? "spin" : ""} ${st === "error" ? "text-bad" : "text-accent"}`} />
        <div className="min-w-0 flex-1">
          <div className="text-[14px] font-semibold">
            {found
              ? st === "ready"
                ? `ZLauncher ${u!.version} is ready to install`
                : st === "installing" || st === "waiting"
                  ? `Installing ZLauncher ${u!.version}…`
                  : `ZLauncher ${u!.version} is out`
              : st === "checking"
                ? "Looking for updates…"
                : st === "error"
                  ? u?.version
                    ? `ZLauncher ${u.version} couldn't be ${u.failed === "install" ? "installed" : "downloaded"}`
                    : "Couldn't look for updates"
                  : "You have the newest version"}
          </div>
          <div className="mt-0.5 text-[13px] text-ink-3">
            {st === "downloading"
              ? `Downloading ${bytes(u!.done)}${u!.total ? ` of ${bytes(u!.total)}` : ""}`
              : st === "waiting"
                ? "Waiting for the other installs to finish, then the launcher restarts into the new version."
              : found && !u!.canInstall
                ? `${u!.reason ?? ""}${u!.homepage ? " Get the new version from the homepage." : ""}`
                : found
                  ? `You have ${u!.current}.${st === "ready" ? " The launcher restarts into the new version." : ""}`
                  : st === "error"
                    ? (u?.error ?? "")
                    : `Version ${u?.current ?? ""}.`}
          </div>
          {st === "downloading" && (
            <div className="bar mt-2.5">
              <i style={{ transform: `scaleX(${pct / 100})` }} />
            </div>
          )}
          {(shown || (found && u?.notes)) && <div className={`mt-2 text-[13px] ${shown ? "text-bad" : "text-ink-2"}`}>{shown ?? u!.notes}</div>}
        </div>
        {found && !u!.canInstall ? (
          u!.homepage && (
            <button className="btn upd sm shrink-0" onClick={() => api.openUrl(HOMEPAGE)}>
              <Icon name="download" /> Homepage
            </button>
          )
        ) : found ? (
          <button className="btn upd sm shrink-0" disabled={busy || st === "downloading" || st === "installing" || st === "waiting"} onClick={() => run(api.selfUpdateInstall)}>
            <Icon name="refresh" className={st === "installing" ? "spin" : ""} /> {st === "ready" ? "Restart to update" : "Update now"}
          </button>
        ) : (
          <button className="btn sm shrink-0" disabled={busy || st === "checking"} onClick={() => run(api.selfUpdateCheck)}>
            <Icon name="refresh" className={st === "checking" ? "spin" : ""} /> Check
          </button>
        )}
      </div>
      {(!u || u.canInstall) && (
      <label className="flex cursor-pointer items-center gap-5 px-4 py-3.5">
        <div className="min-w-0 flex-1">
          <div className="text-[14px] font-semibold">Update ZLauncher automatically</div>
          <div className="mt-0.5 text-[13px] leading-snug text-ink-3">New versions are downloaded in the background and installed when you restart from the title bar. Every update is signed and checked first.</div>
        </div>
        <Toggle on={auto} onChange={setAuto} label="Update ZLauncher automatically" />
      </label>
      )}
    </div>
  );
}

export function AboutPage({ lib, update, settings, save }: { lib: Library; update: SelfUpdate | null; settings: Settings; save: (s: Settings) => void }) {
  const appVersion = useAppVersion();
  const version = update?.current || appVersion;
  const [copied, setCopied] = useState(false);
  const h = lib.host;

  const info = [
    `ZLauncher ${version}`,
    `${h.name || OS_LABEL[h.os]} (${h.os}, ${h.arch}${h.linuxFamily ? `, ${h.linuxFamily} family` : ""})`,
    `Videos: ${h.video ? "on" : "off"}`,
    `Tools listed: ${lib.projects.length}`,
  ].join("\n");
  const copy = () => {
    copyText(info).then(() => {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    }, fail);
  };

  return (
    <div className="relative mx-auto flex max-w-[980px] flex-col gap-9 px-8 pt-4 pb-14">
      <header className="grid min-h-[380px] items-center gap-6 md:grid-cols-[minmax(0,1fr)_400px]">
        <div className="page">
          <h1 className="display text-[56px] leading-[1.02]">ZLauncher</h1>
          <p className="mt-1.5 font-mono text-[13px] text-ink-3">Version {version}</p>
          <p className="mt-4 max-w-[44ch] text-[16px] leading-[1.6] text-ink-2">Every ZSync tool in one place. It finds the right download for your system, installs it the way your system expects, and keeps it current.</p>
          <div className="mt-6 flex flex-wrap gap-2">
            <button className="btn go lg" onClick={() => api.openUrl(HOMEPAGE).catch(fail)}>
              <Icon name="globe" /> Homepage
            </button>
            <button className="btn lg" onClick={() => api.openUrl(SOURCE).catch(fail)}>
              <Icon name="code" /> Source code
            </button>
          </div>
        </div>
        <StageSlot pose="about" draggable className="mx-auto h-[380px] w-full max-w-[400px]" />
      </header>

      <section className="page flex flex-col gap-2.5">
        <h2 className="text-[15px] font-semibold">Updates</h2>
        <UpdateCard u={update} auto={settings.autoUpdate} setAuto={(v) => save({ ...settings, autoUpdate: v })} />
      </section>

      <section className="page flex flex-col gap-2.5">
        <h2 className="text-[15px] font-semibold">Links</h2>
        <div className="card divide-y divide-line overflow-hidden">
          <LinkRow icon="globe" title="zsync.eu" note="The home of all ZSync tools. The launcher shows the same list, live from the site." url={SITE} />
          <LinkRow icon="download" title="ZLauncher homepage" note="Download or reinstall the launcher for Windows, Linux and macOS." url={HOMEPAGE} />
          <LinkRow icon="user" title="TheHolyOneZ" note="The author on GitHub, with every tool and its source code." url={AUTHOR} />
          <LinkRow icon="bug" title="Report a problem" note="Open an issue and paste the system details from below." url={`${SOURCE}/issues`} />
        </div>
      </section>

      <div className="page grid items-start gap-9 md:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
        <section className="flex flex-col gap-2.5">
          <h2 className="text-[15px] font-semibold">License</h2>
          <div className="text-[13.5px] leading-[1.65] text-ink-2">
            <p>
              <span className="font-semibold text-ink">GNU General Public License v3.0 or later.</span> ZLauncher is free and open-source software, © 2026 TheHolyOneZ. You may use, study, share and change it. If you pass on a changed version, it has to stay under the same
              license, with its source code. It comes without any warranty.
            </p>
            <p className="mt-2 text-ink-3">Each tool it installs has its own license, shown on that tool's page.</p>
            <button className="btn sm mt-3" onClick={() => api.openUrl("https://www.gnu.org/licenses/gpl-3.0.html").catch(fail)}>
              <Icon name="external" /> Read the license
            </button>
          </div>
        </section>
        <section className="flex flex-col gap-2.5">
          <h2 className="text-[15px] font-semibold">This system</h2>
          <div className="well relative p-4 pr-24">
            <pre className="selectable m-0 font-mono text-[12px] leading-[1.75] whitespace-pre-wrap text-ink-2">{info}</pre>
            <button className="btn sm absolute top-3 right-3" onClick={copy}>
              <Icon name={copied ? "check" : "copy"} /> {copied ? "Copied" : "Copy"}
            </button>
          </div>
          <p className="text-[12.5px] text-ink-3">Built with Tauri, Rust and React. The Linux install engine is based on ZLynstall.</p>
        </section>
      </div>
    </div>
  );
}
