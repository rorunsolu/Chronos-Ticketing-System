import type {
  TicketListRow,
  TicketPriority,
  TicketStatus,
} from "@/common/types";
import { isAwaitingReply } from "@/common/ticketRules";

// Dashboard table filters (DASHBOARD_REQUIREMENTS.md §4). All filters live in one
// object and combine with AND. Pure functions, so they're unit-tested without React.

// Assignee filter value for tickets with no assignee
export const UNASSIGNED = "unassigned";

export type TicketFilters = {
  status: TicketStatus | "all";
  search: string;
  priorities: TicketPriority[]; // empty = any priority
  assignees: string[]; // user IDs and/or UNASSIGNED; empty = anyone
  awaitingReply: boolean;
};

export type FilterKey = keyof TicketFilters;

export const EMPTY_FILTERS: TicketFilters = {
  status: "all",
  search: "",
  priorities: [],
  assignees: [],
  awaitingReply: false,
};

// The fields the filters read (a subset of TicketListRow)
export type FilterableTicket = Pick<
  TicketListRow,
  | "id"
  | "title"
  | "status"
  | "priority"
  | "assigned_to"
  | "requester_name"
  | "last_comment_perm_level"
>;

export function hasActiveFilters(filters: TicketFilters) {
  return (
    filters.status !== "all" ||
    filters.search.trim() !== "" ||
    filters.priorities.length > 0 ||
    filters.assignees.length > 0 ||
    filters.awaitingReply
  );
}

// True if the ticket passes every filter. `ignore` skips one filter, which is
// how the faceted counts are worked out (see getFacetCounts).
export function matchesFilters(
  ticket: FilterableTicket,
  filters: TicketFilters,
  ignore?: FilterKey,
): boolean {
  if (
    ignore !== "status" &&
    filters.status !== "all" &&
    ticket.status !== filters.status
  )
    return false;

  // Search: title, ticket ID (the short ID shown is a prefix of the full one)
  // and requester name, case-insensitive
  const query = filters.search.trim().toLowerCase();
  if (ignore !== "search" && query !== "") {
    const haystack = [ticket.title, ticket.id, ticket.requester_name ?? ""];
    if (!haystack.some((text) => text.toLowerCase().includes(query)))
      return false;
  }

  if (
    ignore !== "priorities" &&
    filters.priorities.length > 0 &&
    !filters.priorities.includes(ticket.priority)
  )
    return false;

  if (
    ignore !== "assignees" &&
    filters.assignees.length > 0 &&
    !filters.assignees.includes(ticket.assigned_to ?? UNASSIGNED)
  )
    return false;

  if (ignore !== "awaitingReply" && filters.awaitingReply && !isAwaitingReply(ticket))
    return false;

  return true;
}

function countBy<T>(items: T[], key: (item: T) => string) {
  const counts: Record<string, number> = {};
  for (const item of items) {
    const k = key(item);
    counts[k] = (counts[k] ?? 0) + 1;
  }
  return counts;
}

export type FacetCounts = {
  status: Record<string, number>; // per status, plus "all"
  priority: Record<string, number>;
  assignee: Record<string, number>; // per user ID, plus UNASSIGNED
  awaitingReply: number;
};

// §4: each count respects every other active filter but not its own. E.g. the
// "Pending" tab shows how many tickets you'd see if you clicked it, keeping
// your search and priority filter. Missing keys mean 0.
export function getFacetCounts(
  tickets: FilterableTicket[],
  filters: TicketFilters,
): FacetCounts {
  const without = (key: FilterKey) =>
    tickets.filter((ticket) => matchesFilters(ticket, filters, key));

  const forStatus = without("status");
  return {
    status: { ...countBy(forStatus, (t) => t.status), all: forStatus.length },
    priority: countBy(without("priorities"), (t) => t.priority),
    assignee: countBy(without("assignees"), (t) => t.assigned_to ?? UNASSIGNED),
    awaitingReply: without("awaitingReply").filter(isAwaitingReply).length,
  };
}
