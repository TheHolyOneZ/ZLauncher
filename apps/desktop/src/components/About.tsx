import { ReactNode, useMemo, useState } from "react";
import { api, bytes, Library, OS_LABEL, osesOf, Project } from "../api";
import { Icon } from "./Icon";
import { OsIcon } from "./OsIcon";

const LICENSE = /^(A?GPL|LGPL|MIT|Apache|BSD|MPL|ISC|Unlicense|CC|Proprietary|EUPL|Zlib)/i;

export function sentences(text: string): string[] {
  const out: string[] = [];
  let cur = "";
  const parts = text.split(/(?<=[.!?])\s+(?=[A-Z0-9"“(])/);
  for (const p of parts) {
    cur = cur ? `${cur} ${p}` : p;
    if (/\b(e\.g|i\.e|etc|vs|incl|approx)\.$/i.test(cur)) continue;
    out.push(cur.trim());
    cur = "";
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}

export function techLine(all: string[]): { tags: string[]; license: string | null; rest: string[] } {
  const last = all[all.length - 1] ?? "";
  const bits = last.replace(/\.$/, "").split(/\s*·\s*/);
  if (bits.length < 2 || bits.some((b) => b.length > 32 || b.split(" ").length > 4)) {
    return { tags: [], license: null, rest: all };
  }
  const license = bits.find((b) => LICENSE.test(b)) ?? null;
  return { tags: bits.filter((b) => b !== license), license, rest: all.slice(0, -1) };
}

function paragraphs(list: string[]): string[] {
  const out: string[] = [];
  let cur = "";
  for (const s of list) {
    if (cur && cur.length + s.length > 330) {
      out.push(cur);
      cur = s;
    } else {
      cur = cur ? `${cur} ${s}` : s;
    }
  }
  if (cur) out.push(cur);
  return out;
}

function when(d: string | null): string | null {
  if (!d) return null;
  const t = Date.parse(d);
  return Number.isNaN(t) ? d : new Date(t).toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
}

function parse(description: string) {
  const all = sentences(description);
  const { tags, license, rest } = techLine(all);
  return { paras: paragraphs((rest.length ? rest : all).slice(1)), tags, license };
}

export function About({ p }: { p: Project }) {
  const [more, setMore] = useState(false);
  const { paras, tags } = useMemo(() => parse(p.description), [p.description]);
  const long = paras.join(" ").length > 650;
  const shown = long && !more ? paras.slice(0, 1) : paras;
  if (!shown.length && !tags.length) return null;

  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-[17px] font-semibold">What it does</h2>
      {shown.length > 0 && (
        <div className="selectable flex flex-col gap-3.5 text-[15px] leading-[1.7] text-ink-2">
          {shown.map((t, i) => (
            <p key={i} className="max-w-[70ch]">
              {t}
            </p>
          ))}
        </div>
      )}
      {long && (
        <button className="flex items-center gap-1 self-start text-[13.5px] font-medium text-accent hover:underline" onClick={() => setMore(!more)}>
          {more ? "Show less" : "Read the rest"}
          <Icon name="back" className={`!h-3.5 !w-3.5 ${more ? "rotate-90" : "-rotate-90"}`} />
        </button>
      )}
      {tags.length > 0 && (
        <div className="mt-1 flex flex-wrap items-center gap-1.5">
          <span className="mr-1 text-[13px] text-ink-3">Built with</span>
          {tags.map((t) => (
            <span key={t} className="tag !h-6 !px-2 !text-[12.5px]">
              {t}
            </span>
          ))}
        </div>
      )}
    </section>
  );
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5 py-2.5">
      <dt className="text-[12px] text-ink-3">{label}</dt>
      <dd className="m-0 text-[13.5px] font-medium">{children}</dd>
    </div>
  );
}

export function Facts({ p, lib }: { p: Project; lib: Library }) {
  const { license } = useMemo(() => parse(p.description), [p.description]);
  const rec = p.artifacts.find((a) => a.url === p.recommended);
  const oses = osesOf(p);
  const source = p.links.find((l) => l.url.includes("github.com"));
  return (
    <aside className="card sticky top-5 px-4 py-1.5 max-lg:static" aria-label="Facts">
      <dl className="m-0 divide-y divide-line">
        {p.version && (
          <Fact label="Version">
            <span className="font-mono text-[13px]">{p.version}</span>
          </Fact>
        )}
        {when(p.released) && <Fact label="Released">{when(p.released)}</Fact>}
        {rec?.size && <Fact label="Download">{bytes(rec.size)}</Fact>}
        {oses.length > 0 && (
          <Fact label="Runs on">
            <span className="flex flex-wrap gap-x-3 gap-y-1">
              {oses.map((o) => (
                <span key={o} className="flex items-center gap-1.5">
                  <OsIcon os={o} here={o === lib.host.os} size={13} /> {OS_LABEL[o]}
                </span>
              ))}
            </span>
          </Fact>
        )}
        {license && <Fact label="License">{license}</Fact>}
        {p.added && <Fact label="On zsync since">{when(p.added)}</Fact>}
        {source && (
          <Fact label="Source">
            <button className="flex max-w-full items-center gap-1.5 text-accent hover:underline" onClick={() => api.openUrl(source.url)}>
              <span className="truncate">{source.url.replace(/^https:\/\/github\.com\//, "")}</span> <Icon name="external" className="!h-3.5 !w-3.5" />
            </button>
          </Fact>
        )}
      </dl>
    </aside>
  );
}
