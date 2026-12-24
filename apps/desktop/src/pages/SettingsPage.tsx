import { SidebarBlocks } from "../components/SidebarBlocks";
import { ReactNode, useCallback, useEffect, useRef, useState } from "react";
import { AdminStatus, api, ago, AssistantProvider, bytes, canPlayVideo, DeviceCode, GithubStatus, Library, Settings, TtzState } from "../api";
import { Segmented, Select, Toggle } from "../components/Controls";
import { Icon } from "../components/Icon";
import { ask, fail } from "../components/Overlays";
import { Obj, ObjName } from "../components/Obj";

const SECTIONS = [
  { id: "appearance", label: "Appearance" },
  { id: "sidebar", label: "Sidebar" },
  { id: "installing", label: "Installing" },
  { id: "updates", label: "Updates" },
  { id: "assistant", label: "AI assistant" },
  { id: "ttz", label: "Talk to TheZ" },
  { id: "github", label: "GitHub" },
  { id: "storage", label: "Storage" },
] as const;
type SectionId = (typeof SECTIONS)[number]["id"];

function Section({ id, title, note, obj, children }: { id: SectionId; title: string; note: string; obj?: ObjName; children: ReactNode }) {
  return (
    <section id={`set-${id}`} data-section={id} className="flex scroll-mt-6 flex-col gap-3">
      <div className="flex items-end gap-4">
        <div className="min-w-0 flex-1">
          <h2 className="text-[17px] font-semibold">{title}</h2>
          <p className="mt-0.5 text-[13px] text-ink-3">{note}</p>
        </div>
        {obj && <Obj name={obj} size={76} turnWith="section" className="-my-3" />}
      </div>
      <div className="card divide-y divide-line overflow-visible">{children}</div>
    </section>
  );
}

function Row({ title, note, children, stack = false, tight = false }: { title: string; note?: ReactNode; children: ReactNode; stack?: boolean; tight?: boolean }) {
  return (
    <div className={`flex ${tight ? "gap-2" : stack ? "gap-3" : "gap-6"} px-4 py-3.5 ${stack ? "flex-col" : "items-center"}`}>
      <div className="min-w-0 flex-1">
        <div className="text-[14px] font-semibold">{title}</div>
        {note && <div className="mt-0.5 max-w-[68ch] text-[13px] leading-[1.5] text-ink-3">{note}</div>}
      </div>
      <div className={stack ? "" : "shrink-0"}>{children}</div>
    </div>
  );
}

function SectionNav({ root }: { root: React.RefObject<HTMLElement | null> }) {
  const [at, setAt] = useState<SectionId>("appearance");
  const until = useRef(0);
  useEffect(() => {
    const scroller = root.current?.closest("main");
    if (!scroller) return;
    let frame = 0;
    const read = () => {
      frame = 0;
      if (performance.now() < until.current) return;
      const line = scroller.getBoundingClientRect().top + 140;
      const all = [...scroller.querySelectorAll<HTMLElement>("[data-section]")];
      const end = scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 4;
      const hit = end ? all[all.length - 1] : (all.filter((s) => s.getBoundingClientRect().top <= line).pop() ?? all[0]);
      if (hit) setAt(hit.dataset.section as SectionId);
    };
    const onScroll = () => {
      frame ||= requestAnimationFrame(read);
    };
    scroller.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      scroller.removeEventListener("scroll", onScroll);
      cancelAnimationFrame(frame);
    };
  }, [root]);
  const go = (id: SectionId) => {
    setAt(id);
    until.current = performance.now() + 900;
    document.getElementById(`set-${id}`)?.scrollIntoView({ behavior: document.documentElement.dataset.fx === "full" ? "smooth" : "auto", block: "start" });
  };
  return (
    <nav aria-label="Settings sections" className="sticky top-6 flex flex-col gap-px max-lg:hidden">
      {SECTIONS.map((s) => (
        <button key={s.id} className="nav-item !h-[31px]" aria-current={at === s.id} onClick={() => go(s.id)}>
          {s.label}
        </button>
      ))}
    </nav>
  );
}

const SWATCH = {
  dark: { bg: "#0b0c0e", rail: "#101215", card: "#1c1f23", ink: "#eef0f3", dim: "#5c626c", accent: "#4fc1f7" },
  light: { bg: "#eceef1", rail: "#e3e6ea", card: "#ffffff", ink: "#14171b", dim: "#a2a8b1", accent: "#086a9f" },
};

function Preview({ kind }: { kind: "dark" | "light" }) {
  const c = SWATCH[kind];
  return (
    <svg viewBox="0 0 160 96" preserveAspectRatio="xMinYMin slice" className="block h-full w-full" aria-hidden>
      <rect width="160" height="96" fill={c.bg} />
      <rect width="36" height="96" fill={c.rail} />
      {[14, 24, 34, 44].map((y, i) => (
        <rect key={y} x="7" y={y} width={i === 0 ? 22 : 17} height="3.5" rx="1.5" fill={i === 0 ? c.ink : c.dim} />
      ))}
      <rect x="46" y="13" width="40" height="6" rx="2" fill={c.ink} />
      <rect x="46" y="24" width="28" height="3.5" rx="1.5" fill={c.dim} />
      <rect x="46" y="33" width="18" height="7" rx="2" fill={c.accent} />
      <rect x="100" y="12" width="52" height="30" rx="3" fill={c.card} />
      {[46, 83, 120].map((x) => (
        <rect key={x} x={x} y="52" width="32" height="34" rx="3" fill={c.card} />
      ))}
    </svg>
  );
}

function ThemeCard({ kind, on, pick }: { kind: Settings["theme"]; on: boolean; pick: () => void }) {
  return (
    <button type="button" onClick={pick} aria-pressed={on} className="group flex flex-col gap-2 text-left">
      <span className={`relative block aspect-[16/9.6] w-full overflow-hidden rounded-mid transition-shadow duration-200 ${on ? "shadow-[0_0_0_2px_var(--card),0_0_0_4px_var(--accent)]" : "shadow-[0_0_0_1px_var(--line-2)] group-hover:shadow-[0_0_0_1px_var(--ink-3)]"}`}>
        {kind === "system" ? (
          <>
            <Preview kind="light" />
            <span className="absolute inset-0 [clip-path:polygon(0_0,58%_0,42%_100%,0_100%)]">
              <Preview kind="dark" />
            </span>
          </>
        ) : (
          <Preview kind={kind} />
        )}
      </span>
      <span className={`text-[13px] font-medium ${on ? "text-ink" : "text-ink-2"}`}>{kind === "system" ? "Like the system" : kind === "dark" ? "Dark" : "Light"}</span>
    </button>
  );
}

function GithubRows() {
  const [status, setStatus] = useState<GithubStatus | null>(null);
  const [token, setToken] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [code, setCode] = useState<DeviceCode | null>(null);
  const polling = useRef(false);

  const load = () => api.githubStatus().then(setStatus).catch((e) => setError(String(e)));
  useEffect(() => {
    load();
    return () => {
      polling.current = false;
    };
  }, []);

  const saveToken = async () => {
    setBusy(true);
    setError(null);
    try {
      await api.githubSetToken(token);
      setToken("");
      await load();
    } catch (e) {
      setError(String(e));
    } finally {
      setBusy(false);
    }
  };

  const signIn = async () => {
    setError(null);
    try {
      const c = await api.githubDeviceStart();
      setCode(c);
      api.openUrl(c.verificationUri);
      polling.current = true;
      let interval = c.interval;
      const deadline = Date.now() + c.expiresIn * 1000;
      while (polling.current && Date.now() < deadline) {
        await new Promise((r) => setTimeout(r, interval * 1000));
        if (!polling.current) return;
        const r = await api.githubDevicePoll(c.deviceCode, interval);
        if (r.status === "done") break;
        if (r.status === "pending") interval = r.interval;
        else throw new Error(r.status === "denied" ? "Sign-in was cancelled on GitHub." : "The code expired. Try again.");
      }
      setCode(null);
      polling.current = false;
      await load();
    } catch (e) {
      setCode(null);
      polling.current = false;
      setError(String(e));
    }
  };

  if (status?.login) {
    return (
      <Row title={`Signed in as ${status.login}`} note="GitHub lookups use your account's limit (5000 an hour).">
        <button className="btn sm" onClick={() => api.githubSignOut().then(load)}>
          Sign out
        </button>
      </Row>
    );
  }
  return (
    <>
      {status?.deviceFlow && (
        <Row title="Sign in with GitHub" note="A code to enter on github.com; no password goes through the launcher.">
          {!code && (
            <button className="btn" onClick={signIn}>
              Sign in
            </button>
          )}
        </Row>
      )}
      {code && (
        <div className="flex items-center gap-4 px-4 py-4">
          <span className="selectable rounded-ctl bg-bg-2 px-4 py-2 font-mono text-[26px] font-medium tracking-[.22em]">{code.userCode}</span>
          <span className="flex-1 text-[13px] text-ink-2">
            Enter this code on the GitHub page that just opened.
            <span className="mt-1 flex items-center gap-1.5 text-ink-3">
              <Icon name="refresh" className="spin !h-3.5 !w-3.5" /> Waiting for GitHub…
            </span>
          </span>
          <button
            className="btn sm"
            onClick={() => {
              polling.current = false;
              setCode(null);
            }}
          >
            Cancel
          </button>
        </div>
      )}
      {!code && (
        <Row
          stack
          title={status?.deviceFlow ? "Or use a token" : "Personal access token"}
          note={
            <>
              Lifts GitHub's limit for anonymous lookups from 60 to 5000 an hour. No scopes needed; it stays on this computer.{" "}
              <button className="text-accent hover:underline" onClick={() => api.openUrl("https://github.com/settings/personal-access-tokens/new")}>
                Create one
              </button>
            </>
          }
        >
          <div className="flex gap-2">
            <input
              className="input flex-1 font-mono text-[12.5px]"
              type="password"
              placeholder="github_pat_…"
              value={token}
              onChange={(e) => setToken(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && token && saveToken()}
            />
            <button className="btn" disabled={!token || busy} onClick={saveToken}>
              {busy ? "Checking…" : "Save"}
            </button>
          </div>
          {error && <div className="selectable mt-2 text-[13px] text-bad">{error}</div>}
        </Row>
      )}
    </>
  );
}

function BuildCacheRow() {
  const [size, setSize] = useState<number | null>(null);
  const load = () => api.buildCacheSize().then(setSize).catch(() => setSize(null));
  useEffect(() => {
    load();
  }, []);
  return (
    <Row
      title="Build cache"
      note={
        <>
          Sources and compiled output from "Build it yourself". Keeping it makes rebuilds and updates much faster.
          {size !== null && (
            <span className="count ml-1.5 !text-ink-2">{bytes(size) || "0 B"}</span>
          )}
        </>
      }
    >
      <button className="btn danger" disabled={!size} onClick={async () => (await ask({ title: "Delete the build cache?", body: "All cloned sources and build output are deleted. The next build from source starts from scratch.", ok: "Delete", danger: true })) && api.clearBuildCache().then(load).catch(fail)}>
        <Icon name="trash" /> Clear
      </button>
    </Row>
  );
}

function AssistantProviderSettings({ settings, save }: { settings: Settings; save: (s: Settings) => void }) {
  const [key, setKey] = useState("");
  const [hasKey, setHasKey] = useState(false);
  const [models, setModels] = useState<string[]>([]);
  const [modelsLoading, setModelsLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [modelMessage, setModelMessage] = useState("");
  const [modelOpen, setModelOpen] = useState(false);
  const [showAllModels, setShowAllModels] = useState(true);
  const [modelRefresh, setModelRefresh] = useState(0);
  const provider = settings.assistantProvider;
  useEffect(() => { setHasKey(false); api.assistantKeyStatus(provider).then(setHasKey).catch((e) => setMessage(String(e))); }, [provider]);
  const choose = (next: AssistantProvider) => {
    const defaults: Record<AssistantProvider, [string, string]> = {
      ollama: ["qwen2.5", "http://localhost:11434"],
      openai: ["gpt-5-mini", "https://api.openai.com/v1"],
      anthropic: ["claude-opus-5-5", "https://api.anthropic.com"],
      gemini: ["gemini-3.8-flash", "https://generativelanguage.googleapis.com/v1beta"],
      "openai-compatible": ["", "http://localhost:1234/v1"],
    };
    save({ ...settings, assistantProvider: next, assistantModel: defaults[next][0], assistantBaseUrl: defaults[next][1] });
    setModels([]);
    setKey("");
    setModelMessage("");
    setMessage("");
  };
  const discover = useCallback(async () => {
    setModelsLoading(true);
    setBusy(true);
    setModelMessage("Loading models…");
    try { const found = await api.assistantModels(); setModels(found); setModelMessage(found.length ? `${provider === "anthropic" ? "Suggested" : "Loaded"} ${found.length} model${found.length === 1 ? "" : "s"}.` : "No models were returned by this provider."); }
    catch (e) { setModels([]); setModelMessage(String(e)); }
    finally { setBusy(false); setModelsLoading(false); }
  }, [provider]);
  useEffect(() => {
    const timer = window.setTimeout(() => { void discover(); }, 300);
    return () => window.clearTimeout(timer);
  }, [discover, settings.assistantBaseUrl, modelRefresh]);
  const test = async () => {
    setBusy(true); setMessage("");
    try { setMessage(await api.assistantTest()); }
    catch (e) { setMessage(String(e)); }
    finally { setBusy(false); }
  };
  const saveKey = async () => {
    setBusy(true); setMessage("");
    try { await api.assistantSetKey(provider, key); setKey(""); setHasKey(!!key.trim()); setMessage(key.trim() ? "API key saved on this device." : "Saved API key removed."); setModelRefresh((n) => n + 1); }
    catch (e) { setMessage(String(e)); }
    finally { setBusy(false); }
  };
  const needsKey = provider !== "ollama";
  return <Section id="assistant" obj="assistant" title="AI assistant" note="Which model answers, and where it runs.">
    <Row title="Assistant in the sidebar" note="Show or hide the assistant entry without changing its provider settings.">
      <Toggle on={settings.assistantEnabled} onChange={(v) => save({ ...settings, assistantEnabled: v })} label="Assistant in the sidebar" />
    </Row>
    <Row title="Thinking" note="Let the model reason before it answers and show that reasoning in the chat. Works with models that support it (Claude, Gemini, Qwen 3, DeepSeek R1 and others); slower, and uses more tokens on paid providers.">
      <Toggle on={settings.assistantThinking} onChange={(v) => save({ ...settings, assistantThinking: v })} label="Thinking" />
    </Row>
    <Row title="Provider" note="Ollama and OpenAI-compatible endpoints can run entirely on your computer.">
      <Select value={provider} onChange={choose} options={[
        { value: "ollama", label: "Ollama (local)" }, { value: "openai", label: "OpenAI" },
        { value: "anthropic", label: "Anthropic" }, { value: "gemini", label: "Google Gemini" },
        { value: "openai-compatible", label: "OpenAI-compatible endpoint" },
      ]} />
    </Row>
    <Row stack tight title="Model and endpoint" note="Models load automatically. Type to filter or enter a model name directly.">
      <div className="grid gap-2 sm:grid-cols-2">
        <div className="relative">
          <input className="input w-full pr-10" value={settings.assistantModel} onFocus={() => { setModelOpen(true); setShowAllModels(true); }} onBlur={() => window.setTimeout(() => setModelOpen(false), 120)} onChange={(e) => { save({ ...settings, assistantModel: e.target.value }); setShowAllModels(false); setModelOpen(true); }} placeholder={modelsLoading ? "Loading models…" : "Search or enter model name"} aria-label="Model name" role="combobox" aria-expanded={modelOpen && models.length > 0} aria-autocomplete="list" />
          <button type="button" aria-label="Show available models" className="absolute top-[3px] right-[3px] grid h-[30px] w-[30px] place-items-center rounded-[5px] text-ink-3 hover:bg-ink/7 hover:text-ink" onMouseDown={(e) => e.preventDefault()} onClick={() => { setShowAllModels(true); setModelOpen((open) => !open); }}><Icon name="back" className="!h-3.5 !w-3.5 -rotate-90" /></button>
          {modelOpen && models.length > 0 && <div role="listbox" className="menu absolute inset-x-0 top-full z-40 mt-1 max-h-52 overflow-y-auto rounded-mid border border-line-2 bg-raise p-1 shadow-[var(--shadow)]">
            {models.filter((m) => showAllModels || !settings.assistantModel || m.toLowerCase().includes(settings.assistantModel.toLowerCase())).slice(0, 50).map((m) => <button key={m} type="button" role="option" aria-selected={settings.assistantModel === m} className="block w-full truncate rounded-[5px] px-2.5 py-[7px] text-left text-[13px] text-ink-2 hover:bg-ink/7 hover:text-ink" onMouseDown={(e) => e.preventDefault()} onClick={() => { save({ ...settings, assistantModel: m }); setModelOpen(false); setShowAllModels(false); }}>{m}</button>)}
            {!showAllModels && !models.some((m) => m.toLowerCase() === settings.assistantModel.toLowerCase()) && <div className="px-3 py-2 text-[11.5px] text-ink-3">Use “{settings.assistantModel}” as a custom model name</div>}
          </div>}
          <div className="mt-1 truncate text-[11.5px] text-ink-3">{modelMessage}</div>
        </div>
        <input className="input" value={settings.assistantBaseUrl} onChange={(e) => save({ ...settings, assistantBaseUrl: e.target.value })} placeholder="Provider base URL" aria-label="Provider base URL" />
      </div>
    </Row>
    {needsKey && <Row stack title="API key" note={provider === "openai-compatible" ? "Optional for local servers. Stored unencrypted in the local ZSync settings database and sent only to this endpoint." : "Stored unencrypted in the local ZSync settings database and sent only to the selected provider."}>
      <div className="flex gap-2"><input className="input flex-1 font-mono" type="password" value={key} onChange={(e) => setKey(e.target.value)} placeholder={hasKey ? "API key saved. Enter a new one to replace it" : "Paste provider API key"} /><button className="btn" disabled={busy || (!key && !hasKey)} onClick={saveKey}>{key ? "Save key" : "Remove key"}</button></div>
    </Row>}
    <Row title="Check provider" note="Send a short prompt to check the selected model.">
      <button className="btn" disabled={busy} onClick={test}>{busy ? "Connecting…" : "Test connection"}</button>
    </Row>
    {message && <div className="selectable px-4 py-3 text-[13px] text-ink-2">{message}</div>}
  </Section>;
}

function TalkToZSettings({ settings, save }: { settings: Settings; save: (s: Settings) => void }) {
  const [st, setSt] = useState<TtzState | null>(null);
  const [name, setName] = useState("");
  const [signing, setSigning] = useState(false);
  useEffect(() => {
    const load = (first: boolean) => api.ttzState(false).then((s) => { setSt(s); if (first) setName(s.name); }).catch(() => {});
    void load(true);
    const off = api.onTtz(() => void load(false));
    return () => void off.then((f) => f());
  }, []);

  async function signIn() {
    setSigning(true);
    try {
      await api.ttzSignIn();
      setSt(await api.ttzState(true));
    } catch (e) {
      if (!String(e).toLowerCase().includes("cancelled")) fail(e);
    } finally {
      setSigning(false);
    }
  }
  async function signOut() {
    if (!(await ask({ title: "Sign out of TalkToZ?", body: "This launcher stops showing your account's chats until you sign in again. Anonymous chats stay.", ok: "Sign out" }))) return;
    await api.ttzSignOut().catch(fail);
    setSt(await api.ttzState(false));
  }

  const account = st?.account;
  return (
    <Section id="ttz" obj="chat" title="Talk to TheZ" note="Your chats with the developer, encrypted end to end.">
      <Row title="Account" note={account ? `Signed in as ${account.username}. Chats you start as yourself are linked to it, so they show up on the website too.` : "Optional. Shows the chats of your TalkToZ account and lets you write as yourself. Anonymous chats need no account."}>
        {account
          ? <button className="btn" onClick={signOut}>Sign out</button>
          : signing
            ? <button className="btn" onClick={() => api.ttzCancelSignIn()}>Cancel sign-in</button>
            : <button className="btn" onClick={signIn}>Sign in</button>}
      </Row>
      <Row title="Name for anonymous chats" note="TheHolyOneZ sees it instead of “Anonymous”. It is encrypted like your messages. Leave it empty to stay nameless.">
        <input className="input w-[210px]" value={name} maxLength={40} placeholder="No name" aria-label="Name for anonymous chats"
          onChange={(e) => setName(e.target.value)} onBlur={() => { if (st && name.trim() !== st.name) api.ttzSetName(name.trim()).then(() => setSt({ ...st, name: name.trim() })).catch(fail); }} />
      </Row>
      <Row title="Tell me about replies" note="A notice when TheHolyOneZ answers one of your open chats. The launcher checks every minute, or every few minutes from the tray.">
        <Toggle on={settings.notifyReplies} onChange={(v) => save({ ...settings, notifyReplies: v })} label="Tell me about replies" />
      </Row>
      <Row title="Let the assistant use my chats" note="It can read and search your chats and draft messages. What it reads goes to your assistant's AI provider, so it leaves the end-to-end encryption unless you run a local model. Nothing it writes goes out until you press the button on its draft.">
        <Toggle on={settings.assistantTtz} onChange={(v) => save({ ...settings, assistantTtz: v })} label="Let the assistant use my chats" />
      </Row>
    </Section>
  );
}

export function SettingsPage({
  lib,
  settings,
  save,
  admin,
  onAdmin,
}: {
  lib: Library;
  settings: Settings;
  save: (s: Settings) => void;
  admin: AdminStatus | null;
  onAdmin: () => void;
}) {
  const set = <K extends keyof Settings>(k: K, v: Settings[K]) => save({ ...settings, [k]: v });
  const h = lib.host;
  const plugins =
    h.linuxFamily === "debian"
      ? "sudo apt install gstreamer1.0-plugins-good gstreamer1.0-libav"
      : h.linuxFamily === "fedora"
        ? "sudo dnf install gstreamer1-plugins-good gstreamer1-plugin-libav"
        : h.linuxFamily === "suse"
          ? "sudo zypper install gstreamer-plugins-good gstreamer-plugins-libav"
          : "sudo pacman -S gst-plugins-base gst-plugins-good gst-libav";

  const root = useRef<HTMLDivElement>(null);

  return (
    <div ref={root} className="page relative mx-auto grid max-w-[1080px] items-start gap-x-12 px-8 pt-6 pb-24 lg:grid-cols-[168px_minmax(0,1fr)]">
      <header className="mb-8 flex items-center gap-6 lg:col-span-2">
        <div className="min-w-0 flex-1">
          <h1 className="display text-[40px] leading-[1.1]">Settings</h1>
          <p className="mt-2 text-[15px] text-ink-2">Changes apply right away.</p>
        </div>
        <Obj name="settings" size={150} intro turnWith="header" className="-my-4 max-[860px]:hidden" />
      </header>

      <SectionNav root={root} />

      <div className="flex min-w-0 flex-col gap-11">
        {!canPlayVideo && h.os === "linux" && (
          <div className="well flex items-start gap-3.5 p-4 text-[13.5px]">
            <Icon name="warn" className="mt-[3px] text-warn" />
            <div className="min-w-0 flex-1">
              <div className="text-[14px] font-semibold">Promo videos are switched off</div>
              <div className="text-ink-2">This system is missing the video plugins the window needs. Install them, then restart the launcher:</div>
              <code className="selectable mt-2.5 block rounded-ctl bg-bg px-3 py-2 font-mono text-[12px]">{plugins}</code>
            </div>
          </div>
        )}

      <Section id="appearance" title="Appearance" note="Theme, motion and the window.">
        <div className="px-4 pt-4 pb-3.5">
          <div className="grid grid-cols-3 gap-4">
            {(["system", "dark", "light"] as const).map((k) => (
              <ThemeCard key={k} kind={k} on={settings.theme === k} pick={() => set("theme", k)} />
            ))}
          </div>
        </div>
        <Row title="Effects" note="The live 3D scene, objects that turn towards the pointer and animated transitions. Calm keeps the look and stops the motion. Off is the plain launcher. Your system's reduce-motion setting turns Full into Calm.">
          <Segmented
            value={settings.effects ?? "full"}
            onChange={(v) => set("effects", v)}
            options={[
              { value: "full", label: "Full" },
              { value: "calm", label: "Calm" },
              { value: "off", label: "Off" },
            ]}
          />
        </Row>
        <Row title="Show tools as" note="How Discover, Favorites and the categories are laid out.">
          <Segmented
            label="Show tools as"
            value={settings.view === "list" ? "list" : "grid"}
            onChange={(v) => set("view", v)}
            options={[
              { value: "grid", label: "Cards" },
              { value: "list", label: "List" },
            ]}
          />
        </Row>
        <Row title="Play videos on hover" note="Cards with a promo video play it without sound while the pointer is on them.">
          <Toggle on={settings.hoverVideo} onChange={(v) => set("hoverVideo", v)} label="Play videos on hover" />
        </Row>
        {h.os !== "macos" && (
          <Row title="Use the system window frame" note="The window border and buttons of your desktop instead of the launcher's own title bar. Handy with tiling window managers.">
            <Toggle on={settings.systemFrame} onChange={(v) => set("systemFrame", v)} label="Use the system window frame" />
          </Row>
        )}
      </Section>

      <Section id="sidebar" title="Sidebar" note="What shows on the left, and in what order.">
        <SidebarBlocks
          settings={settings}
          save={save}
          icons={{
            browse: <Icon name="grid" />,
            favorites: <Icon name="star" />,
            assistant: <Icon name="spark" />,
            ttz: <Icon name="chat" />,
            installed: <Icon name="box" />,
            downloads: <Icon name="download" />,
            settings: <Icon name="gear" />,
            about: <Icon name="info" />,
          }}
        />
      </Section>

      <Section id="installing" title="Installing" note="What happens when you press Install.">
        {h.os === "linux" && (
          <Row title="Package format" note="A native package is converted for your distribution where needed; the AppImage needs no password.">
            <Segmented
              value={settings.linuxFormat}
              onChange={(v) => set("linuxFormat", v)}
              options={[
                { value: "auto", label: "Native package" },
                { value: "appimage", label: "AppImage first" },
              ]}
            />
          </Row>
        )}
        {admin?.supported && (
          <Row
            title="Administrator rights"
            note={
              admin.unlocked
                ? "Unlocked for this session: installs and removals don't ask for your password. Ends when the launcher closes."
                : "Unlock once for this session instead of a password prompt for every install. Your password goes straight to sudo and is never stored."
            }
          >
            <button className={"btn"} onClick={onAdmin}>
              <Icon name="lock" /> {admin.unlocked ? "Lock" : "Unlock"}
            </button>
          </Row>
        )}
        {admin?.supported && (
          <Row title="Offer it at start-up" note="Ask whether to unlock administrator rights when the launcher starts.">
            <Toggle on={settings.askAdminOnStart} onChange={(v) => set("askAdminOnStart", v)} label="Offer it at start-up" />
          </Row>
        )}
        <Row title="Desktop shortcut" note="Add one for every new install. Each one can be changed in the Library.">
          <Toggle on={settings.desktopShortcut} onChange={(v) => set("desktopShortcut", v)} label="Desktop shortcut" />
        </Row>
        <Row title="Delete installers afterwards" note="Remove the downloaded file once it is installed.">
          <Toggle on={settings.deleteAfterInstall} onChange={(v) => set("deleteAfterInstall", v)} label="Delete installers afterwards" />
        </Row>
      </Section>

      <Section id="updates" title="Updates" note="Finding new tools and new versions.">
        <Row title="Tell me about updates" note="A system notification when a newer version of something you have is out. Each version only once.">
          <Toggle on={settings.notifyUpdates} onChange={(v) => set("notifyUpdates", v)} label="Tell me about updates" />
        </Row>
        <Row title="Check the websites every" note="How old the download information may get before it is looked up again.">
          <Select
            className="w-[150px]"
            value={settings.crawlHours}
            onChange={(v) => set("crawlHours", v)}
            options={[1, 3, 6, 12, 24, 72].map((n) => ({ value: n, label: n === 1 ? "hour" : n < 24 ? `${n} hours` : n === 24 ? "day" : `${n / 24} days` }))}
          />
        </Row>
        <Row title="Check now" note={`Tool list updated ${ago(lib.fetchedAt)}.`}>
          <button className="btn" onClick={() => api.refresh(true)}>
            <Icon name="refresh" className={lib.crawling ? "spin" : ""} /> {lib.crawling ? `Checking ${lib.crawling[0]}/${lib.crawling[1]}` : "Check everything"}
          </button>
        </Row>
      </Section>

      <AssistantProviderSettings settings={settings} save={save} />

      <TalkToZSettings settings={settings} save={save} />

      <Section id="github" title="GitHub" note="Optional. For tools hosted only on GitHub and for builds from source.">
        <GithubRows />
      </Section>

      <Section id="storage" title="Storage" note="What the launcher keeps on disk.">
        <BuildCacheRow />
        <Row title="Download information" note="Forget what was found on the websites and look everything up again.">
          <button className="btn" onClick={() => api.clearCache().catch(fail)}>
            Look up again
          </button>
        </Row>
      </Section>
      </div>
    </div>
  );
}
