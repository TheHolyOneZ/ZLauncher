import { useSyncExternalStore } from "react";

export type Pose = "discover" | "downloads" | "about";

export interface StageState {
  slot: { el: HTMLElement; pose: Pose } | null;
  webgl: "pending" | "on" | "off";
  progress: number | null;
  working: boolean;
}

let state: StageState = { slot: null, webgl: "pending", progress: null, working: false };
const subs = new Set<() => void>();

export const spin = { x: 0, y: 0, vx: 0, vy: 0, held: false };

export const stage = {
  get: () => state,
  set(patch: Partial<StageState>) {
    if ((Object.keys(patch) as (keyof StageState)[]).every((k) => state[k] === patch[k])) return;
    state = { ...state, ...patch };
    subs.forEach((f) => f());
  },
  subscribe(f: () => void) {
    subs.add(f);
    return () => {
      subs.delete(f);
    };
  },
};

export const useStage = () => useSyncExternalStore(stage.subscribe, stage.get);
