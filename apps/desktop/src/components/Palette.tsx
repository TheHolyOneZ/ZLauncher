import { KeyboardEvent, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { api, installable, Job, Library, Project, summary } from "../api";
import { isActive } from "../state";
import { Icon } from "./Icon";
import { categorySign, Sign } from "./Sign";
import { fail } from "./Overlays";

export interface Command {
  id: string;
  label: string;
  icon: string;
  keys?: string;
  words?: string;
  run: () => void;
}

type Row = { kind: "command"; key: string; command: Command } | { kind: "tool"; key: string; tool: Project; act: { label: string; run: () => void } | null };

const MAX_TOOLS = 8;

function score(words: string[], title: string, rest: string): number {
  const t = title.toLowerCase();
  const bare = t.replace(/^z[-\s]?/, "");
  let total = 0;
  for (const w of words) {
    if (t === w || bare === w) total += 120;
    else if (t.startsWith(w) || bare.startsWith(w)) total += 80;
    else if (t.includes(w)) total += 50;
    else if (rest.includes(` ${w}`)) total += 18;
    else if (rest.includes(w)) total += 8;
    else return 0;
  }
  return total;
}

function mainAction(p: Project, lib: Library, job: Job | undefined): { label: string; run: () => void } | null {
  if (isActive(job)) return null;
  const i = p.installed;
  if (i?.present && i.update) return { label: `Update to ${i.update}`, run: () => api.install(p.id).catch(fail) };
  if (i?.present) return { label: "Open", run: () => api.launch(p.id).catch(fail) };
  if (p.recommended) return { label: "Install", run: () => api.install(p.id).catch(fail) };
  const here = p.artifacts.find((a) => a.os === lib.host.os && !installable(a.kind, lib.host.os));
  if (here) return { label: "Download", run: () => api.install(p.id, here.url).catch(fail) };
  return null;
}

export function Palette({ lib, jobs, commands, open, close, mac }: { lib: Library; jobs: Record<string, Job>; commands: Command[]; open: (id: string) => void; close: () => void; mac: boolean }) {
  const [q, setQ] = useState("");
  const [at, setAt] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const before = useRef(document.activeElement);

  useEffect(() => {
    input.current?.focus();
    const back = before.current;
    return () => {
      if (back instanceof HTMLElement && back.isConnected) back.focus({ preventScroll: true });
    };
  }, []);

  const rows = useMemo<Row[]>(() => {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    const cmds = commands
      .map((c) => ({ c, s: words.length ? score(words, c.label, ` ${(c.words ?? "").toLowerCase()}`) : 1 }))
      .filter((x) => x.s > 0)
      .sort((a, b) => b.s - a.s);
    const rank = (p: Project) => {
      if (!words.length) return p.installed?.present ? 1 : 0;
      const s = score(words, p.title, ` ${p.description} ${p.categories.join(" ")}`.toLowerCase());
      return s > 0 ? Math.max(1, s - (p.retired ? 40 : 0) + (p.installed?.present ? 4 : 0)) : 0;
    };
    const tools = lib.projects
      .map((p) => ({ p, s: rank(p) }))
      .filter((x) => x.s > 0)
      .sort((a, b) => b.s - a.s || (b.p.added ?? "").localeCompare(a.p.added ?? ""))
      .slice(0, words.length ? MAX_TOOLS : 4);
    const commandRows = cmds.map(({ c }): Row => ({ kind: "command", key: `c-${c.id}`, command: c }));
    const toolRows = tools.map(({ p }): Row => ({ kind: "tool", key: `t-${p.id}`, tool: p, act: mainAction(p, lib, jobs[p.id]) }));
    return (tools[0]?.s ?? 0) > (cmds[0]?.s ?? 0) ? [...toolRows, ...commandRows] : [...commandRows, ...toolRows];
  }, [q, commands, lib, jobs]);

  const index = Math.min(at, Math.max(0, rows.length - 1));
  useLayoutEffect(() => {
    list.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: "nearest" });
  }, [index, rows]);

  const run = (r: Row | undefined, act: boolean) => {
    if (!r || (act && r.kind === "tool" && !r.act)) return;
    close();
    if (r.kind === "command") r.command.run();
    else if (act) r.act?.run();
    else open(r.tool.id);
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.key === "Escape") {
      e.preventDefault();
      e.nativeEvent.stopImmediatePropagation();
      close();
    } else if (e.key === "ArrowDown" || (e.key === "Tab" && !e.shiftKey)) {
      e.preventDefault();
      if (rows.length) setAt((index + 1) % rows.length);
    } else if (e.key === "ArrowUp" || (e.key === "Tab" && e.shiftKey)) {
      e.preventDefault();
      if (rows.length) setAt((index - 1 + rows.length) % rows.length);
    } else if (e.key === "Enter" && !e.nativeEvent.isComposing) {
      e.preventDefault();
      run(rows[index], e.ctrlKey || e.metaKey);
    }
  };

  const chosen = rows[index];
  let group = "";
  return (
    <div className="scrim fixed inset-0 z-[92] flex items-start justify-center px-6 pt-[12vh]" onMouseDown={(e) => e.target === e.currentTarget && close()}>
      <div role="dialog" aria-modal="true" aria-label="Search tools and commands" className="dialog flex max-h-[min(560px,72vh)] w-full max-w-[660px] flex-col overflow-hidden" onKeyDown={onKey}>
        <div className="flex h-[54px] shrink-0 items-center gap-3 border-b border-line px-4">
          <Icon name="search" className="!h-[18px] !w-[18px] text-ink-3" />
          <input
            ref={input}
            role="combobox"
            aria-expanded
            aria-controls="palette-list"
            aria-activedescendant={chosen ? `palette-${chosen.key}` : undefined}
            aria-label="Search tools and commands"
            className="h-full min-w-0 flex-1 bg-transparent text-[16px] outline-none placeholder:text-ink-3"
            placeholder="Find a tool or type a command"
            spellCheck={false}
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setAt(0);
            }}
          />
          <span className="kbd">Esc</span>
        </div>
        <div ref={list} id="palette-list" role="listbox" className="scroll min-h-0 flex-1 p-1.5">
          {rows.length === 0 && (
            <div className="flex items-center gap-5 px-4 py-6">
              <Sign name="search" size={44} />
              <div>
                <div className="font-semibold">Nothing called “{q}”</div>
                <p className="mt-0.5 text-[13px] text-ink-3">Try part of the name, or what the tool should do.</p>
              </div>
            </div>
          )}
          {rows.map((r, i) => {
            const title = r.kind === "tool" ? "Tools" : "Commands";
            const head = title !== group;
            group = title;
            return (
              <div key={r.key}>
                {head && <div className="label px-2.5 pt-2 pb-1">{title}</div>}
                <div
                  id={`palette-${r.key}`}
                  role="option"
                  aria-selected={i === index}
                  className={`flex cursor-pointer items-center gap-3 rounded-ctl px-2.5 ${r.kind === "tool" ? "h-[50px]" : "h-[38px]"} ${i === index ? "bg-raise shadow-[0_0_0_1px_var(--line),var(--edge)]" : ""}`}
                  onMouseMove={() => i !== index && setAt(i)}
                  onClick={(e) => run(r, e.ctrlKey || e.metaKey)}
                >
                  {r.kind === "command" ? (
                    <>
                      <Icon name={r.command.icon} className={i === index ? "text-accent" : "text-ink-3"} />
                      <span className="flex-1 truncate text-[14px]">{r.command.label}</span>
                      {r.command.keys && <span className="kbd">{r.command.keys}</span>}
                    </>
                  ) : (
                    <>
                      <Sign name={categorySign(r.tool.category)} size={24} className="mx-1.5" />
                      <span className="min-w-0 flex-1">
                        <span className="flex items-baseline gap-2">
                          <span className="text-[14px] font-semibold">{r.tool.title}</span>
                          {r.tool.version && <span className="count">{r.tool.version}</span>}
                          {r.tool.installed?.present && <span className="text-[11.5px] text-accent">{r.tool.installed.update ? "Update ready" : "Installed"}</span>}
                        </span>
                        <span className="block truncate text-[12.5px] text-ink-3">{summary(r.tool)}</span>
                      </span>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
        <div className="flex h-9 shrink-0 items-center gap-4 border-t border-line bg-bg-2 px-4 text-[12px] text-ink-3">
          <span className="flex items-center gap-1.5">
            <span className="kbd">↵</span> {chosen?.kind === "tool" ? "Show" : "Run"}
          </span>
          {chosen?.kind === "tool" && chosen.act && (
            <span className="flex items-center gap-1.5">
              <span className="kbd">{mac ? "⌘ ↵" : "Ctrl ↵"}</span> {chosen.act.label}
            </span>
          )}
          <span className="ml-auto flex items-center gap-1.5">
            <span className="kbd">↑</span>
            <span className="kbd">↓</span> Move
          </span>
        </div>
      </div>
    </div>
  );
}
