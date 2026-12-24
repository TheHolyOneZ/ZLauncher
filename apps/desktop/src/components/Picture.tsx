import { useState } from "react";
import { convertFileSrc } from "@tauri-apps/api/core";

const inTauri = "__TAURI_INTERNALS__" in window;

export function Picture({ src, width = 640, className = "", eager = false, onMissing }: { src: string; width?: 640 | 1280; className?: string; eager?: boolean; onMissing?: () => void }) {
  const [failed, setFailed] = useState<string | null>(null);
  const small = inTauri && failed !== src;
  return (
    <img
      className={`picture ${className}`}
      src={small ? convertFileSrc(`${width}/${src}`, "picture") : src}
      alt=""
      loading={eager ? undefined : "lazy"}
      decoding="async"
      draggable={false}
      onError={() => (small ? setFailed(src) : onMissing?.())}
    />
  );
}
