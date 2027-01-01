import { Fragment, lazy, Profiler, ReactNode, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useTransition } from "react";
import { invoke } from "@tauri-apps/api/core";
import { AdminStatus, api, canPlayVideo, Job, SelfUpdate, Settings } from "./api";
import { Icon } from "./components/Icon";
import { AdminDialog } from "./components/AdminDialog";
import { ResizeEdges, TitleBar, useSystemFrame } from "./components/TitleBar";
import { Toasts } from "./components/Toasts";
import { Overlays } from "./components/Overlays";
import { devNote, markAction, onRender } from "./perf";
import { Browse, Filters, Sort } from "./pages/Browse";
import { Downloads } from "./pages/Downloads";
import { Installed } from "./pages/Installed";
import { ProjectPage } from "./pages/ProjectPage";
import { AboutPage } from "./pages/AboutPage";
import { SettingsPage } from "./pages/SettingsPage";
import { Assistant } from "./components/Assistant";
import { TalkToZ } from "./components/TalkToZ";
import { isActive, useJobs, useLibrary } from "./state";
import { EffectsProvider, useEffectsLevel } from "./effects";
import { NavIndicator } from "./components/NavIndicator";
import { Block, blockHidden, blockOrder } from "./sidebar";
import { updateAll } from "./components/projectMenu";
import { Command, Palette } from "./components/Palette";
import { StatusBar } from "./components/StatusBar";
import { Mark } from "./components/Mark";
import { Sign } from "./components/Sign";

const Stage = lazy(() => import("./components/stage/Stage"));

function StageLayer() {
  const { level } = useEffectsLevel();
  const [warm, setWarm] = useState(false);
  useEffect(() => {
    let idle = 0;
    const t = window.setTimeout(() => {
      if ("requestIdleCallback" in window) idle = window.requestIdleCallback(() => setWarm(true), { timeout: 900 });
      else setWarm(true);
    }, 220);
    return () => {
      window.clearTimeout(t);
      if (idle && "cancelIdleCallback" in window) window.cancelIdleCallback(idle);
    };
  }, []);
  if (level === "off" || !warm) return null;
  return (
    <Suspense fallback={null}>
      <Stage />
    </Suspense>
  );
}

const isTyping = (t: EventTarget | null) => t instanceof HTMLElement && (t.isContentEditable || t.matches("input, textarea, select"));

function dismissBoot(): () => void {
  const boot = document.getElementById("boot");
  if (!boot) return () => {};
  let frame = requestAnimationFrame(() => {
    frame = requestAnimationFrame(() => boot.classList.add("out"));
  });
  const gone = window.setTimeout(() => boot.remove(), 900);
  return () => {
    cancelAnimationFrame(frame);
    window.clearTimeout(gone);
  };
}

type Tab = "browse" | "installed" | "downloads" | "settings" | "about";

function parked(away: boolean): { className: string; "aria-hidden"?: boolean } {
  return away ? { className: "discover-layer discover-away", "aria-hidden": true } : { className: "discover-layer" };
}

const NO_FILTERS: Filters = { q: "", os: "all", cat: null, retired: false, fav: false };

export default function App() {
  const { library, error: libraryError, reload } = useLibrary();
  const { jobs, history, clear } = useJobs(reload);
  const [openId, setOpenIdNow] = useState<string | null>(null);
  const [tab, setTabNow] = useState<Tab>("browse");
  const [navigating, startNav] = useTransition();
  const setOpenId = useCallback((id: string | null) => {
    markAction(id ? `open ${id}` : "back");
    startNav(() => setOpenIdNow(id));
  }, []);
  const setTab = useCallback((t: Tab) => {
    markAction(`tab ${t}`);
    startNav(() => setTabNow(t));
  }, []);
  const [settings, setSettings] = useState<Settings | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [filters, setFiltersNow] = useState<Filters>(NO_FILTERS);
  const setFilters = useCallback((f: Filters) => {
    markAction(`filter os=${f.os} cat=${f.cat ?? "-"} q=${f.q ? "…" : "-"} fav=${f.fav}`);
    setFiltersNow(f);
  }, []);
  const search = useRef<HTMLInputElement>(null);
  const main = useRef<HTMLElement>(null);

  useEffect(() => {
    api.settings().then(setSettings).catch((e) => setError(String(e)));
    const h = new URLSearchParams(location.hash.slice(1));
    if (h.get("p")) setOpenId(h.get("p"));
    if (h.get("tab")) setTab(h.get("tab") as Tab);
    if (h.has("still")) document.documentElement.classList.add("still");
    if (h.has("fav")) setFilters({ ...NO_FILTERS, fav: true });
    if (h.has("assistant")) setAssistantOpen(true);
    if (h.has("ttz")) setTtzOpen(true);
  }, []);

  useEffect(() => {
    const t = settings?.theme;
    if (!t) return;
    const root = document.documentElement;
    root.classList.add("swap");
    if (t === "dark" || t === "light") {
      root.dataset.theme = t;
      localStorage.setItem("zl-theme", t);
    } else {
      delete root.dataset.theme;
      localStorage.removeItem("zl-theme");
    }
    const settled = window.setTimeout(() => root.classList.remove("swap"), 80);
    return () => window.clearTimeout(settled);
  }, [settings?.theme]);

  useSystemFrame(!!settings?.systemFrame, library?.host.os ?? "linux");

  const [admin, setAdmin] = useState<AdminStatus | null>(null);
  const [adminOpen, setAdminOpen] = useState(false);
  const [assistantOpen, setAssistantOpen] = useState(false);
  const [ttzOpen, setTtzOpen] = useState(false);
  const [ttzUnread, setTtzUnread] = useState(0);
  const [ttzStart, setTtzStart] = useState<string | null>(null);
  const [ttzReply, setTtzReply] = useState<{ id: string; text: string } | null>(null);
  const checkTtz = useCallback(() => {
    api.ttzState(false).then((s) => setTtzUnread(s.chats.filter((c) => c.unread).length)).catch(() => {});
  }, []);
  useEffect(() => {
    checkTtz();
    const off = api.onTtz(checkTtz);
    const replies = api.onTtzReply((r) => {
      setTtzReply(r);
      window.setTimeout(() => setTtzReply((cur) => (cur === r ? null : cur)), 9000);
    });
    return () => {
      off.then((f) => f());
      replies.then((f) => f());
    };
  }, [checkTtz]);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const adminWaiter = useRef<((unlocked: boolean) => void) | null>(null);
  const refreshAdmin = useCallback(() => {
    api.adminStatus().then(setAdmin).catch(() => {});
  }, []);
  useEffect(() => {
    refreshAdmin();
    const t = window.setInterval(refreshAdmin, 60_000);
    return () => window.clearInterval(t);
  }, [refreshAdmin]);
  const offered = useRef(false);
  useEffect(() => {
    if (offered.current || !admin || !settings) return;
    offered.current = true;
    if (admin.supported && !admin.unlocked && settings.askAdminOnStart) {
      const t = window.setTimeout(() => setAdminOpen(true), 900);
      return () => window.clearTimeout(t);
    }
  }, [admin, settings]);
  const toggleAdmin = useCallback(() => {
    if (admin?.unlocked) api.adminLock().then(refreshAdmin);
    else setAdminOpen(true);
  }, [admin, refreshAdmin]);
  const requestAssistantAdmin = useCallback(() => new Promise<boolean>((resolve) => {
    adminWaiter.current = resolve;
    setAdminOpen(true);
  }), []);

  const [selfUpdate, setSelfUpdate] = useState<SelfUpdate | null>(null);
  useEffect(() => {
    api.selfUpdateStatus().then(setSelfUpdate).catch(() => {});
    const off = api.onSelfUpdate(setSelfUpdate);
    return () => {
      off.then((f) => f());
    };
  }, []);
  const updateWaiting = !!selfUpdate?.version && ["available", "downloading", "ready", "waiting", "installing"].includes(selfUpdate.state);

  const browseView = tab === "browse" && !openId;
  const browseScroll = useRef(0);
  useLayoutEffect(() => {
    main.current?.scrollTo({ top: browseView ? browseScroll.current : 0 });
  }, [browseView, tab, openId]);
  useEffect(() => {
    browseScroll.current = 0;
    if (browseView) main.current?.scrollTo({ top: 0 });
  }, [filters.cat, filters.fav]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = isTyping(e.target);
      const mod = e.ctrlKey || e.metaKey;
      const layered = assistantOpen || ttzOpen || adminOpen || paletteOpen;
      const pages: Record<string, Tab> = { "1": "browse", "2": "installed", "3": "downloads", ",": "settings" };
      if (mod && !e.altKey && e.key.toLowerCase() === "k") {
        e.preventDefault();
        if (!adminOpen) setPaletteOpen((v) => !v);
      } else if (mod && !e.altKey && !e.shiftKey && pages[e.key] && !layered) {
        e.preventDefault();
        setTab(pages[e.key]);
        setOpenId(null);
      } else if (e.key === "/" && !mod && !typing && !layered) {
        e.preventDefault();
        setTab("browse");
        setOpenId(null);
        search.current?.focus();
        search.current?.select();
      } else if (e.key === "Escape") {
        if (ttzOpen) setTtzOpen(false);
        else if (assistantOpen) setAssistantOpen(false);
        else if (openId) setOpenId(null);
        else if (typing) (e.target as HTMLElement).blur();
        else if (filters.q || filters.cat || filters.fav || filters.os !== "all") setFilters(NO_FILTERS);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [openId, filters, assistantOpen, ttzOpen, adminOpen, paletteOpen]);

  const counts = useMemo(() => {
    const m = new Map<string, number>();
    for (const p of library?.projects ?? []) {
      if (p.retired) continue;
      for (const c of new Set([p.category, ...p.categories])) if (c) m.set(c, (m.get(c) ?? 0) + 1);
    }
    return [...m.entries()].sort((a, b) => b[1] - a[1]);
  }, [library?.projects]);

  useEffect(() => {
    if (!import.meta.env.DEV || !library || !new URLSearchParams(location.hash.slice(1)).has("autopilot")) return;
    const ids = library.projects.filter((p) => p.video).slice(0, 4).map((p) => p.id);
    let n = 0;
    const first = Number(new URLSearchParams(location.hash.slice(1)).get("autopilot")) || 3000;
    const every = Number(new URLSearchParams(location.hash.slice(1)).get("every")) || 3000;
    let t = 0;
    const start = window.setTimeout(() => {
      t = window.setInterval(() => {
      const step = n++;
      const q = new URLSearchParams(location.hash.slice(1));
      if (q.has("cards")) {
        const cards = [...document.querySelectorAll<HTMLElement>(".discover-layer .tool")].slice(0, 10);
        const from = cards[(step - 1 + cards.length) % cards.length];
        const to = cards[step % cards.length];
        if (step > 0) from?.dispatchEvent(new MouseEvent("mouseout", { bubbles: true, relatedTarget: to }));
        to?.dispatchEvent(new MouseEvent("mouseover", { bubbles: true, relatedTarget: from }));
        markAction(`hover card ${step % cards.length}`);
        devNote(`hover card ${step % cards.length}, ${document.querySelectorAll("video").length} video elements`);
        return;
      }
      if (q.has("tabs")) setTab(step % 2 === 0 ? "settings" : "browse");
      else if (step % 2 === 0) setOpenId(ids[(step / 2) % ids.length]);
      else setOpenId(null);
      }, every);
    }, first - every);
    return () => {
      window.clearTimeout(start);
      window.clearInterval(t);
    };
  }, [!!library]);

  useEffect(() => {
    if (!import.meta.env.DEV || !library || !location.hash.includes("sweep")) return;
    const start = performance.now() + 2500;
    let frame = 0;
    const step = (now: number) => {
      frame = requestAnimationFrame(step);
      if (now < start) return;
      const t = (now - start) / 1000;
      const el = main.current;
      if (el && location.hash.includes("sweep=scroll")) el.scrollTop = (Math.sin(t * 0.9) * 0.5 + 0.5) * Math.min(2400, el.scrollHeight - el.clientHeight);
      const x = window.innerWidth * (0.55 + 0.35 * Math.sin(t * 1.3));
      const y = window.innerHeight * (0.5 + 0.35 * Math.cos(t * 1.7));
      window.dispatchEvent(new PointerEvent("pointermove", { clientX: x, clientY: y, pointerType: "mouse", bubbles: true }));
    };
    frame = requestAnimationFrame(step);
    let frames = 0;
    const count = () => {
      frames++;
      counter = requestAnimationFrame(count);
    };
    let counter = requestAnimationFrame(count);
    const report = window.setInterval(() => {
      invoke("log", { message: `sweep: ${frames / 2} fps, ${document.visibilityState}, focus ${document.hasFocus()}` }).catch(() => {});
      frames = 0;
    }, 2000);
    return () => {
      cancelAnimationFrame(frame);
      cancelAnimationFrame(counter);
      window.clearInterval(report);
    };
  }, [!!library]);

  const ready = !!library && !!settings;
  const loadError = error ?? libraryError ?? null;
  useEffect(() => (ready || loadError ? dismissBoot() : undefined), [ready, !!loadError]);
  useEffect(() => {
    if (ready) {
      requestAnimationFrame(() =>
        invoke("log", { message: `ready: ${library!.projects.length} tools, video ${canPlayVideo ? "on" : "off"}${location.hash ? `, view ${location.hash}` : ""}` }).catch(() => {}),
      );
    }
  }, [ready]);

  const save = (s: Settings) => {
    setSettings(s);
    api.setSettings(s).catch(console.error);
  };
  const latest = useRef(settings);
  latest.current = settings;
  const toggleFav = useCallback((id: string) => {
    const s = latest.current;
    if (!s) return;
    const favs = s.favorites ?? [];
    const next = { ...s, favorites: favs.includes(id) ? favs.filter((f) => f !== id) : [...favs, id] };
    setSettings(next);
    api.setSettings(next).catch(console.error);
  }, []);
  const setSort = useCallback((sort: Sort) => {
    const s = latest.current;
    if (!s) return;
    const next = { ...s, sort };
    setSettings(next);
    api.setSettings(next).catch(console.error);
  }, []);

  const setView = useCallback((view: Settings["view"]) => {
    const s = latest.current;
    if (!s) return;
    const next = { ...s, view };
    setSettings(next);
    api.setSettings(next).catch(console.error);
  }, []);

  const fx = (content: ReactNode) => <EffectsProvider level={settings?.effects ?? "full"}>{content}</EffectsProvider>;

  if (!library || !settings) {
    return fx(
      loadError ? (
        <div className="grid h-full place-items-center">
          <div className="flex max-w-[60ch] flex-col items-center gap-3 text-center">
            <Mark size={44} />
            <h1 className="mt-2 text-[18px] font-semibold">ZLauncher couldn't start</h1>
            <div className="selectable text-[13px] text-ink-2">{loadError}</div>
            <button className="btn mt-2" onClick={() => location.reload()}>
              Try again
            </button>
          </div>
        </div>
      ) : null,
    );
  }

  const present = library.projects.filter((p) => p.installed?.present);
  const updatable = present.filter((p) => p.installed?.update);
  const updates = updatable.length;
  const active = Object.values(jobs).filter(isActive).length;
  const project = openId ? library.projects.find((p) => p.id === openId) : undefined;
  const go = (t: Tab) => {
    setTab(t);
    setOpenId(null);
  };
  const pickCategory = (c: string | null) => {
    setFilters({ ...filters, cat: c, fav: false });
    go("browse");
  };
  const favorites = settings.favorites ?? [];
  const browsing = tab === "browse" && !project;
  const mac = library.host.os === "macos";
  const openAssistant = () => setAssistantOpen(true);
  const openTtz = (id: string | null) => {
    setTtzStart(id);
    setTtzOpen(true);
    setTtzReply(null);
  };

  const tabItem = (t: Tab, label: string, icon: string, count: number, live: boolean) => (
    <button key={t} className="nav-item" aria-current={tab === t && !openId && (t !== "browse" || (!filters.cat && !filters.fav))} onClick={() => (t === "browse" ? pickCategory(null) : go(t))}>
      <Icon name={icon} />
      {label}
      {count > 0 && <span className={`count ml-auto ${live ? "live" : ""}`}>{count}</span>}
    </button>
  );
  const blocks: Record<Block, ReactNode> = {
    browse: tabItem("browse", "Discover", "grid", 0, false),
    favorites: (
      <button
        key="favorites"
        className="nav-item"
        aria-current={tab === "browse" && !openId && filters.fav}
        onClick={() => {
          setFilters({ ...NO_FILTERS, fav: true });
          go("browse");
        }}
      >
        <Icon name="star" />
        Favorites
        {favorites.length > 0 && <span className="count ml-auto">{favorites.length}</span>}
      </button>
    ),
    assistant: settings.assistantEnabled ? (
      <button key="assistant" className="nav-item" onClick={openAssistant}>
        <Icon name="spark" /> Assistant
      </button>
    ) : null,
    ttz: (
      <button key="ttz" className="nav-item" onClick={() => openTtz(null)}>
        <Icon name="chat" /> Talk to TheZ
        {ttzUnread > 0 && (
          <span className="count live ml-auto" role="img" aria-label={`${ttzUnread} new ${ttzUnread === 1 ? "reply" : "replies"}`}>
            {ttzUnread}
          </span>
        )}
      </button>
    ),
    installed: tabItem("installed", "Library", "box", updates || present.length, updates > 0),
    downloads: tabItem("downloads", "Downloads", "download", active, true),
    settings: tabItem("settings", "Settings", "gear", 0, false),
    about: tabItem("about", "About", "info", updateWaiting ? 1 : 0, true),
  };
  const sideOrder = blockOrder(settings.sidebar).filter((b) => !blockHidden(settings.sidebarHidden, b));

  const shelf = filters.fav ? "Favorites" : (filters.cat ?? "Discover");
  const where = project
    ? [shelf, project.title]
    : tab === "browse"
      ? [shelf, ...(filters.q ? [`“${filters.q}”`] : [])]
      : [{ installed: "Library", downloads: "Downloads", settings: "Settings", about: "About" }[tab]];
  const ownFrame = !settings.systemFrame || mac;
  const navKey = `${tab}|${openId ?? ""}|${filters.cat ?? ""}|${filters.fav}|${sideOrder.join(",")}`;

  const key = (k: string) => (mac ? `⌘${k}` : `Ctrl ${k}`);
  const nextTheme = document.documentElement.dataset.theme === "light" || (settings.theme === "system" && window.matchMedia("(prefers-color-scheme: light)").matches) ? "dark" : "light";
  const commands: Command[] = [
    ...(updates > 0 ? [{ id: "update-all", label: updates === 1 ? `Update ${updatable[0].title}` : `Update all ${updates} tools`, icon: "up", words: "upgrade", run: () => void updateAll(updatable.filter((p) => !isActive(jobs[p.id]))) }] : []),
    { id: "check", label: "Check for updates", icon: "refresh", words: "refresh crawl websites", run: () => void api.refresh(true) },
    { id: "discover", label: "Go to Discover", icon: "grid", keys: key("1"), words: "browse home catalogue", run: () => pickCategory(null) },
    { id: "library", label: "Go to Library", icon: "box", keys: key("2"), words: "installed", run: () => go("installed") },
    { id: "downloads", label: "Go to Downloads", icon: "download", keys: key("3"), words: "installs jobs", run: () => go("downloads") },
    { id: "settings", label: "Open Settings", icon: "gear", keys: key(","), words: "preferences options", run: () => go("settings") },
    ...(settings.assistantEnabled ? [{ id: "assistant", label: "Ask the assistant", icon: "spark", words: "ai chat help", run: openAssistant }] : []),
    { id: "ttz", label: "Write to TheHolyOneZ", icon: "chat", words: "talk to thez support message bug", run: () => openTtz(null) },
    { id: "theme", label: `Switch to the ${nextTheme} theme`, icon: nextTheme === "light" ? "sun" : "moon", words: "appearance colour color mode", run: () => save({ ...settings, theme: nextTheme }) },
    { id: "view", label: settings.view === "list" ? "Show tools as cards" : "Show tools as a list", icon: settings.view === "list" ? "grid" : "rows", words: "layout density table", run: () => { setView(settings.view === "list" ? "grid" : "list"); pickCategory(filters.cat); } },
    ...(admin?.supported ? [{ id: "admin", label: admin.unlocked ? "Lock administrator rights" : "Unlock administrator rights", icon: "lock", words: "sudo password root", run: toggleAdmin }] : []),
    { id: "about", label: "About ZLauncher", icon: "info", words: "version license", run: () => go("about") },
  ];

  return fx(
    <div className={`relative z-10 flex h-full flex-col ${ownFrame && !mac ? "frameless" : ""}`}>
      {ownFrame && <TitleBar os={library.host.os} where={where} admin={admin} onAdmin={toggleAdmin} update={updateWaiting ? selfUpdate : null} onUpdate={() => (selfUpdate?.state === "ready" && selfUpdate.canInstall ? api.selfUpdateInstall().catch(() => go("about")) : go("about"))} />}
      {ownFrame && !mac && <ResizeEdges />}
      <div className="relative flex min-h-0 flex-1">
        <aside className="rail flex w-[236px] shrink-0 flex-col gap-4 border-r border-line px-2.5 pt-3 pb-3">
          <label className="relative flex items-center">
            <Icon name="search" className="pointer-events-none absolute left-2.5 !h-[15px] !w-[15px] text-ink-3" />
            <input
              ref={search}
              className="input !h-[34px] w-full pr-8 pl-8 text-[13.5px]"
              placeholder="Search tools"
              aria-label="Search tools"
              spellCheck={false}
              value={filters.q}
              onChange={(e) => {
                setFilters({ ...filters, q: e.target.value });
                setTab("browse");
                setOpenId(null);
              }}
            />
            {filters.q ? (
              <button className="absolute right-1.5 grid h-6 w-6 place-items-center rounded-xs text-ink-3 hover:text-ink" title="Clear the search" onClick={() => setFilters({ ...filters, q: "" })}>
                <Icon name="x" className="!h-3.5 !w-3.5" />
              </button>
            ) : (
              <span className="kbd pointer-events-none absolute right-2">/</span>
            )}
          </label>

          <nav className="nav-main relative flex flex-col gap-px">
            <NavIndicator active={navKey} />
            {sideOrder.map((b) => (
              <Fragment key={b}>{blocks[b]}</Fragment>
            ))}
          </nav>

          <div className="scroll -mx-1 flex min-h-0 flex-1 flex-col gap-px px-1">
            <div className="label px-2 pt-1 pb-1.5">Categories</div>
            {counts.map(([c, n]) => (
              <button key={c} className="nav-item !h-[30px]" aria-current={tab === "browse" && !openId && filters.cat === c} onClick={() => pickCategory(filters.cat === c && browsing ? null : c)}>
                <span className="truncate">{c}</span>
                <span className="count ml-auto">{n}</span>
              </button>
            ))}
          </div>
        </aside>

        <main
          ref={main}
          className="scroll relative flex-1 overflow-x-hidden [scrollbar-gutter:stable]"
          onScroll={(e) => {
            if (browseView) browseScroll.current = e.currentTarget.scrollTop;
          }}
        >
          <StageLayer />
          {library.projects.length === 0 ? (
            <div className="relative grid h-full place-items-center">
              {library.catalogueError ? (
                <div className="page flex max-w-[46ch] flex-col items-center text-center">
                  <Sign name="search" size={88} />
                  <h1 className="display mt-6 text-[24px]">The tool list didn't load</h1>
                  <p className="mt-2 text-ink-2">ZLauncher couldn't reach zsync.eu. Check your connection, then try again.</p>
                  <p className="selectable mt-2 font-mono text-[12px] text-ink-3">{library.catalogueError}</p>
                  <button className="btn go mt-5" onClick={() => api.refresh(true)}>
                    <Icon name="refresh" /> Try again
                  </button>
                </div>
              ) : (
                <div className="flex flex-col items-center gap-4 text-ink-2">
                  <Mark size={40} />
                  Loading the tool list from zsync.eu…
                  <span className="bar indet w-40">
                    <i />
                  </span>
                </div>
              )}
            </div>
          ) : (
            <>
              <div {...parked(!browsing)}>
                <Profiler id="Browse" onRender={onRender}>
                  <Browse
                    active={browsing}
                    lib={library}
                    jobs={jobs}
                    hover={settings.hoverVideo}
                    filters={filters}
                    setFilters={setFilters}
                    open={setOpenId}
                    favorites={favorites}
                    toggleFav={toggleFav}
                    sort={(settings.sort as Sort) ?? "newest"}
                    setSort={setSort}
                    view={settings.view === "list" ? "list" : "grid"}
                    setView={setView}
                    categories={counts}
                  />
                </Profiler>
              </div>
              <div className="contents">
                {project ? (
                  <Profiler id="ProjectPage" onRender={onRender}>
                    <ProjectPage key={project.id} p={project} lib={library} job={jobs[project.id]} back={() => setOpenId(null)} open={setOpenId} pickCategory={pickCategory} clearJob={clear} fav={favorites.includes(project.id)} toggleFav={() => toggleFav(project.id)} />
                  </Profiler>
                ) : tab === "browse" ? null : tab === "installed" ? (
                  <Installed lib={library} jobs={jobs} open={setOpenId} discover={() => pickCategory(null)} />
                ) : tab === "downloads" ? (
                  <Downloads jobs={jobs} history={history} clear={clear} open={setOpenId} discover={() => pickCategory(null)} />
                ) : tab === "about" ? (
                  <AboutPage lib={library} update={selfUpdate} settings={settings} save={save} />
                ) : (
                  <SettingsPage lib={library} settings={settings} save={save} admin={admin} onAdmin={toggleAdmin} />
                )}
              </div>
            </>
          )}
        </main>
      </div>
      <StatusBar lib={library} jobs={jobs} updates={updates} openDownloads={() => go("downloads")} openLibrary={() => go("installed")} openPalette={() => setPaletteOpen(true)} mac={mac} />
      {navigating && <div className="navbar" aria-hidden />}
      {ttzOpen && <TalkToZ key={ttzStart ?? "list"} start={ttzStart} close={() => { setTtzOpen(false); checkTtz(); }} titleBar={ownFrame} mac={mac} />}
      {assistantOpen && <Assistant lib={library} jobs={jobs} close={() => setAssistantOpen(false)} openProject={(id) => { setAssistantOpen(false); go("browse"); setOpenId(id); }} openSettings={() => { setAssistantOpen(false); go("settings"); }} openChat={(id) => { setAssistantOpen(false); openTtz(id); }} admin={admin} requestAdmin={requestAssistantAdmin} settings={settings} save={save} titleBar={ownFrame} />}
      {adminOpen && (
        <AdminDialog
          askOnStart={settings.askAdminOnStart}
          setAskOnStart={(v) => save({ ...settings, askAdminOnStart: v })}
          done={(unlocked) => {
            setAdminOpen(false);
            refreshAdmin();
            adminWaiter.current?.(unlocked);
            adminWaiter.current = null;
          }}
        />
      )}
      {paletteOpen && <Palette lib={library} jobs={jobs} commands={commands} mac={mac} close={() => setPaletteOpen(false)} open={(id) => { setAssistantOpen(false); setTtzOpen(false); setOpenId(id); }} />}
      <Toasts jobs={jobs} open={(id: string) => setOpenId(id)} onDismiss={(j: Job) => clear(j.projectId)} reply={ttzReply} openReply={openTtz} dismissReply={() => setTtzReply(null)} />
      <Overlays />
    </div>,
  );
}
