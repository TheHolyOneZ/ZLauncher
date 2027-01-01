import { CSSProperties } from "react";

interface Parts {
  lo?: string;
  hi: string;
  on: string;
}

const SIGNS = {
  developer: { lo: "M4 8h40v24l-8 8H4z", hi: "M10 15h7l9 9-9 9h-7l9-9z", on: "M27 29h10v4H27z" },
  files: { lo: "M6 12h6v26h22v6H6z", hi: "M15 4h17v10h10v21H15zM35 4l7 7h-7z", on: "M24 16l9 6.5-9 6.5z" },
  security: { lo: "M7 22h34v14l-8 8H7z", hi: "M12 19v-7l8-8h8l8 8v7h-6v-4.5L25.5 10h-3L18 14.5V19z", on: "M21 28h6v10h-6z" },
  system: {
    lo: "M15 4h4v6h-4zM22 4h4v6h-4zM29 4h4v6h-4zM15 38h4v6h-4zM22 38h4v6h-4zM29 38h4v6h-4zM4 15h6v4H4zM4 22h6v4H4zM4 29h6v4H4zM38 15h6v4h-6zM38 22h6v4h-6zM38 29h6v4h-6z",
    hi: "M12 12h24v17l-7 7H12zM19 19v10h10V19z",
    on: "M21 21h6v6h-6z",
  },
  writing: { lo: "M33 4h3l8 8v3l-4 4L29 8z", hi: "M27 10l11 11-17 17-15 4 4-15z", on: "M26 40h18v4H22z" },
  gaming: { lo: "M4 17h11l7 7-7 7H4zM44 17H33l-7 7 7 7h11z", hi: "M17 44V33l7-7 7 7v11z", on: "M17 4v11l7 7 7-7V4z" },
  discord: { lo: "M7 14h37l-1.2 6H5.8zM5.2 28h37l-1.2 6H4z", hi: "M17 4h6.5l-6 40H11zM32 4h6.5l-6 40H26z", on: "M35.5 28h6.7l-1.2 6h-6.4z" },
  library: { lo: "M6 22h36v15l-7 7H6zM18 28v5h12v-5z", hi: "M4 4h40v4l-4 4H4z", on: "M10 15h28v4H10z" },
  download: { lo: "M4 28h7v9h26v-9h7v9l-7 7H11l-7-7z", hi: "M20 4h8v11h-8z", on: "M11 17h26L24 30z" },
  search: { lo: "M33.5 29l10.5 10.5-4.5 4.5L29 33.5z", hi: "M19 4a15 15 0 1 1 0 30 15 15 0 0 1 0-30zM19 10a9 9 0 1 0 0 18 9 9 0 0 0 0-18z", on: "M19 13.5h5.5L13.5 24.5V19z" },
  chat: { lo: "M20 4h24v22h-7V12H20z", hi: "M4 15h30v20H18l-9 9v-9H4z", on: "M10 22.5h18v4.5H10z" },
  assistant: { lo: "M47 24l-12 6-6-6 6-6zM1 24l12-6 6 6-6 6z", hi: "M24 1l6 12-6 6-6-6zM24 47l-6-12 6-6 6 6z", on: "M24 21.2l2.8 2.8-2.8 2.8-2.8-2.8z" },
  favorites: { hi: "M23 5.5v29.6L11.5 43l3-14.2L4 19l13-1.5z", on: "M25 5.5v29.6L36.5 43l-3-14.2L44 19l-13-1.5z" },
  build: { lo: "M25 19l6 6-20 20-6-6z", hi: "M18 12l8-8 14 14-8 8z", on: "M34.5 28.5l8-8 3.5 3.5-8 8z" },
} satisfies Record<string, Parts>;

export type SignName = keyof typeof SIGNS;

const CATEGORY: Record<string, SignName> = {
  "Developer tools": "developer",
  "Security & privacy": "security",
  "Files & media": "files",
  "Gaming & modding": "gaming",
  "Writing & productivity": "writing",
  "System & desktop": "system",
  Discord: "discord",
};
export const categorySign = (category: string | null | undefined): SignName => CATEGORY[category ?? ""] ?? "build";

export function Sign({ name, size, className = "", style }: { name: SignName; size?: number; className?: string; style?: CSSProperties }) {
  const { lo, hi, on }: Parts = SIGNS[name];
  return (
    <svg viewBox="0 0 48 48" width={size} height={size} aria-hidden="true" data-sign={name} className={`sign ${className}`} style={style}>
      {lo && <path className="lo" d={lo} />}
      <path className="hi" d={hi} />
      <path className="on" d={on} />
    </svg>
  );
}
