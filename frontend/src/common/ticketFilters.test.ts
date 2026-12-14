import { describe, expect, it } from "vitest";
import {
  EMPTY_FILTERS,
  getFacetCounts,
  hasActiveFilters,
  matchesFilters,
  UNASSIGNED,
  type FilterableTicket,
  type TicketFilters,
} from "@/common/ticketFilters";

function ticket(overrides: Partial<FilterableTicket> = {}): FilterableTicket {
  return {
    id: "3f2a9c10-0000-4000-8000-000000000001",
    title: "Webhook retries flood our endpoint",
    status: "open",
    priority: "high",
    assigned_to: "agent-1",
    requester_name: "Kofi Asante",
    last_comment_perm_level: "agent",
    ...overrides,
  };
}

const filters = (overrides: Partial<TicketFilters>): TicketFilters => ({
  ...EMPTY_FILTERS,
  ...overrides,
});

describe("matchesFilters", () => {
  it.each([
    // [case, ticket overrides, filter overrides, expected]
    ["no filters", {}, {}, true],
    ["status matches", {}, { status: "open" }, true],
    ["status differs", {}, { status: "pending" }, false],
    ["search: title, any case", {}, { search: "WEBHOOK" }, true],
    ["search: requester", {}, { search: "kofi" }, true],
    ["search: short ID as shown (uppercase)", {}, { search: "3F2A9C10" }, true],
    ["search: surrounding spaces ignored", {}, { search: "  flood " }, true],
    ["search: no match", {}, { search: "invoice" }, false],
    ["search: null requester doesn't crash", { requester_name: null }, { search: "kofi" }, false],
    ["priority in the list", {}, { priorities: ["high", "urgent"] }, true],
    ["priority not in the list", {}, { priorities: ["low"] }, false],
    ["assignee in the list", {}, { assignees: ["agent-1"] }, true],
    ["assignee not in the list", {}, { assignees: ["agent-2"] }, false],
    ["unassigned matches UNASSIGNED", { assigned_to: null }, { assignees: [UNASSIGNED] }, true],
    ["assigned doesn't match UNASSIGNED", {}, { assignees: [UNASSIGNED] }, false],
    ["awaiting: last comment by user", { last_comment_perm_level: "user" }, { awaitingReply: true }, true],
    ["awaiting: no comments (D-28)", { last_comment_perm_level: null }, { awaitingReply: true }, true],
    ["awaiting: last comment by agent", {}, { awaitingReply: true }, false],
    ["filters combine with AND", {}, { status: "open", priorities: ["low"] }, false],
  ] as const)("%s", (_case, ticketOverrides, filterOverrides, expected) => {
    expect(
      matchesFilters(
        ticket(ticketOverrides as Partial<FilterableTicket>),
        filters(filterOverrides as Partial<TicketFilters>),
      ),
    ).toBe(expected);
  });

  it("skips the ignored filter", () => {
    expect(
      matchesFilters(ticket(), filters({ status: "pending" }), "status"),
    ).toBe(true);
  });
});

describe("hasActiveFilters", () => {
  it.each([
    [{}, false],
    [{ search: "   " }, false],
    [{ search: "x" }, true],
    [{ status: "closed" }, true],
    [{ priorities: ["low"] }, true],
    [{ assignees: [UNASSIGNED] }, true],
    [{ awaitingReply: true }, true],
  ] as const)("%j → %s", (overrides, expected) => {
    expect(hasActiveFilters(filters(overrides as Partial<TicketFilters>))).toBe(
      expected,
    );
  });
});

describe("getFacetCounts", () => {
  const tickets = [
    ticket({ id: "a", status: "open", priority: "high", last_comment_perm_level: "user" }),
    ticket({ id: "b", status: "open", priority: "low", assigned_to: null }),
    ticket({ id: "c", status: "pending", priority: "high", last_comment_perm_level: null }),
    ticket({ id: "d", status: "resolved", priority: "urgent" }),
  ];

  it("counts everything with no filters", () => {
    const counts = getFacetCounts(tickets, EMPTY_FILTERS);
    expect(counts.status).toEqual({ all: 4, open: 2, pending: 1, resolved: 1 });
    expect(counts.priority).toEqual({ high: 2, low: 1, urgent: 1 });
    expect(counts.assignee).toEqual({ "agent-1": 3, [UNASSIGNED]: 1 });
    expect(counts.awaitingReply).toBe(2);
  });

  it("each count ignores its own filter but respects the others", () => {
    const counts = getFacetCounts(
      tickets,
      filters({ status: "open", priorities: ["high"] }),
    );
    // Tabs ignore the status filter but keep priority = high: a (open), c (pending)
    expect(counts.status).toEqual({ all: 2, open: 1, pending: 1 });
    // Priority ignores itself but keeps status = open: a (high), b (low)
    expect(counts.priority).toEqual({ high: 1, low: 1 });
    // Awaiting reply keeps both: only a
    expect(counts.awaitingReply).toBe(1);
  });
});
