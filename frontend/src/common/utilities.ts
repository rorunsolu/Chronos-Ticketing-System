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
