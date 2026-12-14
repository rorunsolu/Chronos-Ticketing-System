import type { TicketStatus } from "@/common/types";

// Frontend SLA maths for the dashboard table (DASHBOARD_REQUIREMENTS.md §5).
// The backend sets the deadlines (getSlaDeadlines); this only reads them.
// Pure functions: `now` is passed in (ms since epoch) so they're testable and
// share one clock (useNow).

export type SlaState = "overdue" | "due_soon" | "on_schedule" | "resolved";

// Fixed group order for the table (not alphabetical)
export const SLA_STATE_ORDER: SlaState[] = [
  "overdue",
  "due_soon",
  "on_schedule",
  "resolved",
];

// D-22: "Due soon" when under 25% of the SLA window is left
export const DUE_SOON_SHARE = 0.25;

// The ticket fields the SLA maths needs (a subset of TicketListRow)
export type SlaInput = {
  status: TicketStatus;
  first_responded_at: string | null;
  response_due_at: string | null;
  resolution_due_at: string | null;
  first_response_minutes: number | null;
  resolution_minutes: number | null;
};

export type SlaInfo = {
  state: SlaState;
  // D-20: which deadline is counting down. null for resolved/closed tickets.
  target: "response" | "resolution" | null;
  // ms since epoch, or null when there's no deadline (no SLA policy, or resolved)
  dueAt: number | null;
  // Negative once overdue. null when there's no deadline.
  msLeft: number | null;
  // Share of the window used, 0–1 (capped). null when the window length is unknown.
  fractionUsed: number | null;
};

function parseTime(value: string | null): number | null {
  if (value === null) return null;
  const ms = Date.parse(value);
  return Number.isNaN(ms) ? null : ms;
}

export function isFinishedStatus(status: TicketStatus) {
  return status === "resolved" || status === "closed";
}

// D-20: response deadline until first_responded_at is set, then resolution.
// Returns the deadline and its window length in ms (null if unknown).
function getActiveDeadline(ticket: SlaInput) {
  if (ticket.first_responded_at === null) {
    return {
      target: "response" as const,
      dueAt: parseTime(ticket.response_due_at),
      windowMs:
        ticket.first_response_minutes === null
          ? null
          : ticket.first_response_minutes * 60_000,
    };
  }
  return {
    target: "resolution" as const,
    dueAt: parseTime(ticket.resolution_due_at),
    windowMs:
      ticket.resolution_minutes === null
        ? null
        : ticket.resolution_minutes * 60_000,
  };
}

export function getSlaInfo(ticket: SlaInput, now: number): SlaInfo {
  // D-27: resolved and closed tickets go in Resolved; their SLA no longer runs
  if (isFinishedStatus(ticket.status)) {
    return {
      state: "resolved",
      target: null,
      dueAt: null,
      msLeft: null,
      fractionUsed: null,
    };
  }

  const { target, dueAt, windowMs } = getActiveDeadline(ticket);

  // No deadline to count down: nothing can be late
  if (dueAt === null) {
    return {
      state: "on_schedule",
      target,
      dueAt: null,
      msLeft: null,
      fractionUsed: null,
    };
  }

  const msLeft = dueAt - now;

  // Every deadline is set as "change time + policy duration", so the window
  // starts at dueAt − windowMs (§5). Used = elapsed ÷ window, kept within 0–1.
  const fractionUsed =
    windowMs === null || windowMs <= 0
      ? null
      : Math.min(1, Math.max(0, (windowMs - msLeft) / windowMs));

  let state: SlaState;
  if (msLeft <= 0) state = "overdue";
  else if (windowMs !== null && msLeft < windowMs * DUE_SOON_SHARE)
    state = "due_soon";
  else state = "on_schedule";

  return { state, target, dueAt, msLeft, fractionUsed };
}

// How many tickets are in each SLA state right now (health bar / stat cards, D-26).
export function countBySlaState(
  tickets: SlaInput[],
  now: number,
): Record<SlaState, number> {
  const counts: Record<SlaState, number> = {
    overdue: 0,
    due_soon: 0,
    on_schedule: 0,
    resolved: 0,
  };
  for (const ticket of tickets) counts[getSlaInfo(ticket, now).state] += 1;
  return counts;
}

// Sort order for the table: active tickets by their active deadline, soonest
// (or most overdue) first, then tickets with no deadline, then resolved/closed.
// Ordering by deadline is the same as ordering by time left, so this needs no clock.
export function compareBySla(a: SlaInput, b: SlaInput): number {
  const rank = (t: SlaInput) => {
    if (isFinishedStatus(t.status)) return 2;
    return getActiveDeadline(t).dueAt === null ? 1 : 0;
  };
  const byRank = rank(a) - rank(b);
  if (byRank !== 0) return byRank;

  const dueA = getActiveDeadline(a).dueAt ?? 0;
  const dueB = getActiveDeadline(b).dueAt ?? 0;
  return dueA - dueB;
}

// "41m 09s" under an hour, "2h 48m" under a day, "3d 4h" beyond that.
// Takes the absolute value, so it works for both "left" and "overdue".
export function formatSlaDuration(ms: number): string {
  const totalSeconds = Math.floor(Math.abs(ms) / 1000);
  const days = Math.floor(totalSeconds / 86_400);
  const hours = Math.floor((totalSeconds % 86_400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  if (days > 0) return `${days}d ${hours}h`;
  if (hours > 0) return `${hours}h ${String(minutes).padStart(2, "0")}m`;
  return `${minutes}m ${String(seconds).padStart(2, "0")}s`;
}
