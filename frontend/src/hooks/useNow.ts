import { useSyncExternalStore } from "react";

// One shared clock for the whole app (DASHBOARD_REQUIREMENTS.md §5): a single
// setInterval runs while anything is subscribed, instead of one timer per cell.

const TICK_MS = 1000;

let now = Date.now();
let timer: ReturnType<typeof setInterval> | undefined;
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  if (listeners.size === 1) {
    now = Date.now();
    timer = setInterval(() => {
      now = Date.now();
      listeners.forEach((notify) => notify());
    }, TICK_MS);
  }
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) {
      clearInterval(timer);
      timer = undefined;
    }
  };
}

// Returns the current time in ms, rounded down to `granularityMs`.
// React only re-renders when the snapshot changes, so useNow(60_000) re-renders
// once a minute even though the clock ticks every second. Use a coarse value for
// work that doesn't need per-second updates (e.g. regrouping the table).
export function useNow(granularityMs = TICK_MS): number {
  return useSyncExternalStore(
    subscribe,
    () => Math.floor(now / granularityMs) * granularityMs,
  );
}
