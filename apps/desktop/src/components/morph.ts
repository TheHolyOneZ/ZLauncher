import { gsap } from "../effects";

let saved: { id: string; rect: DOMRect; at: number } | null = null;

export function leaveFrom(id: string, el: Element | null | undefined) {
  const rect = el?.getBoundingClientRect();
  saved = rect && rect.width > 0 ? { id, rect, at: performance.now() } : null;
}

export function arriveAt(id: string, el: HTMLElement | null | undefined): boolean {
  const from = saved;
  saved = null;
  if (!el || !from || from.id !== id || performance.now() - from.at > 1500) return false;
  const to = el.getBoundingClientRect();
  const seen = (r: DOMRect) => r.bottom > 0 && r.top < window.innerHeight;
  if (!to.width || !seen(to) || !seen(from.rect)) return false;
  gsap.fromTo(
    el,
    { x: from.rect.left - to.left, y: from.rect.top - to.top, scale: from.rect.width / to.width, transformOrigin: "0 0", zIndex: 20 },
    { x: 0, y: 0, scale: 1, duration: 0.62, ease: "expo.out", force3D: true, clearProps: "transform,transformOrigin,zIndex" },
  );
  return true;
}

export function returnTo(find: (id: string) => HTMLElement | null) {
  const id = saved?.id;
  if (id?.startsWith("back:")) arriveAt(id, find(id.slice(5)));
}
