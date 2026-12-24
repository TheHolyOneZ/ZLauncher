import { ReactNode, useEffect, useId, useRef, useState } from "react";
import { Icon } from "./Icon";

export interface Option<T extends string | number> {
  value: T;
  label: string;
  hint?: string;
  title?: string;
  icon?: ReactNode;
}

export function Select<T extends string | number>({
  value,
  options,
  onChange,
  className = "",
  size = "md",
  label,
  disabled = false,
}: {
  value: T;
  options: Option<T>[];
  onChange: (v: T) => void;
  className?: string;
  size?: "sm" | "md";
  label?: string;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [focus, setFocus] = useState(0);
  const root = useRef<HTMLDivElement>(null);
  const id = useId();
  const current = options.find((o) => o.value === value) ?? options[0];

  useEffect(() => {
    if (!open) return;
    setFocus(Math.max(0, options.findIndex((o) => o.value === value)));
    const away = (e: MouseEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    window.addEventListener("mousedown", away);
    return () => window.removeEventListener("mousedown", away);
  }, [open, options, value]);

  const pick = (v: T) => {
    onChange(v);
    setOpen(false);
  };

  const onKey = (e: React.KeyboardEvent) => {
    if (!open && (e.key === "Enter" || e.key === " " || e.key === "ArrowDown")) {
      e.preventDefault();
      setOpen(true);
    } else if (open) {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        setOpen(false);
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        setFocus((f) => Math.min(options.length - 1, f + 1));
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setFocus((f) => Math.max(0, f - 1));
      } else if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        pick(options[focus].value);
      }
    }
  };

  const h = size === "sm" ? "h-[34px] text-[12.5px] rounded-[8px] pl-3 pr-2.5" : "h-[36px] text-[13.5px] rounded-ctl pl-3 pr-2.5";
  return (
    <div ref={root} className={`relative ${className}`}>
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={id}
        aria-label={label}
        disabled={disabled}
        className={`flex w-full items-center gap-2 border bg-bg-2 font-medium text-ink transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${h} ${
          open ? "border-accent ring-3 ring-hi" : "border-line-2 hover:border-ink/30"
        }`}
        onClick={() => setOpen(!open)}
        onKeyDown={onKey}
      >
        {current?.icon}
        <span className="min-w-0 flex-1 truncate text-left">{current?.label}</span>
        <Icon name="back" className={`!h-3.5 !w-3.5 shrink-0 text-ink-3 transition-transform ${open ? "rotate-90" : "-rotate-90"}`} />
      </button>
      {open && (
        <div
          id={id}
          role="listbox"
          className="menu absolute right-0 z-40 mt-1.5 max-h-64 min-w-full max-w-[min(360px,85vw)] overflow-y-auto overflow-x-hidden rounded-mid border border-line-2 bg-raise p-1 shadow-[var(--shadow)]"
        >
          {options.map((o, i) => (
            <button
              key={String(o.value)}
              type="button"
              role="option"
              aria-selected={o.value === value}
              className={`flex w-full items-center gap-2.5 rounded-[5px] px-2.5 py-[7px] text-left text-[13px] whitespace-nowrap ${
                i === focus ? "bg-ink/7 text-ink" : "text-ink-2"
              }`}
              onMouseEnter={() => setFocus(i)}
              onClick={() => pick(o.value)}
            >
              {o.icon}
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">{o.label}</span>
                {o.hint && <span className="block text-[12px] text-ink-3">{o.hint}</span>}
              </span>
              <Icon name="check" className={`!h-4 !w-4 text-accent ${o.value === value ? "" : "invisible"}`} />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function Toggle({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label?: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      className={`relative h-[22px] w-[40px] shrink-0 rounded-[6px] border transition-colors duration-200 ${on ? "border-transparent bg-accent" : "border-line-2 bg-bg-2 hover:border-ink/30"}`}
      onClick={() => onChange(!on)}
    >
      <span
        className={`absolute top-1/2 left-[2px] h-[16px] w-[16px] rounded-[4px] transition-[transform,background-color] duration-300 ease-[var(--snap)] ${on ? "bg-on-accent" : "bg-ink-3"}`}
        style={{ transform: `translate(${on ? 18 : 0}px, -50%)` }}
      />
    </button>
  );
}

export function Segmented<T extends string | number>({ value, options, onChange, label }: { value: T; options: Option<T>[]; onChange: (v: T) => void; label?: string }) {
  const onKey = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const by = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0;
    if (!by) return;
    e.preventDefault();
    e.stopPropagation();
    const at = options.findIndex((o) => o.value === value);
    const next = (at + by + options.length) % options.length;
    onChange(options[next].value);
    e.currentTarget.querySelectorAll<HTMLButtonElement>("button")[next]?.focus();
  };
  return (
    <div role="radiogroup" aria-label={label} className="seg" onKeyDown={onKey}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <button key={String(o.value)} type="button" role="radio" aria-checked={on} aria-label={o.label || o.title} title={o.title} tabIndex={on ? 0 : -1} className={on ? "on" : ""} onClick={() => onChange(o.value)}>
            {o.icon}
            {o.label}
          </button>
        );
      })}
    </div>
  );
}
