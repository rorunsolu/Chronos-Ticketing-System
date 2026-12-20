export const isProduction = import.meta.env.MODE === "production";

// e.g. "2 Dec 2026, 14:05" in the viewer's locale and time zone
const dateTimeFormat = new Intl.DateTimeFormat(undefined, {
  dateStyle: "medium",
  timeStyle: "short",
});

// Formats an ISO timestamp from the API for display
export function formatDateTime(value: string | Date): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? String(value) : dateTimeFormat.format(date);
}

// e.g. "just now", "46m ago", "3h ago", "2d ago". `now` is passed in so callers
// can share one clock (useNow) instead of each reading Date.now().
export function formatRelativeTime(value: string, now: number): string {
  const ms = Date.parse(value);
  if (Number.isNaN(ms)) return value;

  const minutes = Math.floor((now - ms) / 60_000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.floor(hours / 24)}d ago`;
}

// Short form of a UUID for display until tickets get a readable number (Phase 4)
export function shortTicketId(id: string): string {
  return id.slice(0, 8).toUpperCase();
}
