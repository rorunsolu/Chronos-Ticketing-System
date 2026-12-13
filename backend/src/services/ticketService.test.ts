import { describe, expect, it } from "vitest";
import {
  getAssignDecision,
  getCloseDecision,
  getEditDecision,
  getSlaDeadlines,
  type Ticket,
  type TicketStatus,
} from "./ticketService.js";

const OWNER_ID = "owner-id";
const OTHER_USER_ID = "other-user-id";

// Builds a full Ticket with sensible defaults, so each test only spells out
// the fields it actually cares about.
function makeTicket(overrides: Partial<Ticket> = {}): Ticket {
  return {
    id: "ticket-id",
    title: "Test ticket",
    description: "Something is broken",
    status: "open",
    priority: "medium",
    assigned_to: null,
    created_by: OWNER_ID,
    created_at: "2026-12-01T00:00:00Z",
    updated_at: "2026-12-01T00:00:00Z",
    sla_policy_id: null,
    first_responded_at: null,
    response_due_at: null,
    resolution_due_at: null,
    ...overrides,
  };
}

// D-17: agents and admins can close any ticket; a user can close tickets they created.
// Someone else's ticket is "not_found" for a user (D-29).
describe("getCloseDecision", () => {
  it.each([
    // [permission level, caller, ticket status, expected]
    ["agent", OTHER_USER_ID, "open", "ok"],
    ["admin", OTHER_USER_ID, "resolved", "ok"],
    ["user", OWNER_ID, "open", "ok"],
    ["user", OWNER_ID, "resolved", "ok"],
    ["user", OTHER_USER_ID, "open", "not_found"],
    // Visibility is checked before status, so a stranger can't learn it's closed
    ["user", OTHER_USER_ID, "closed", "not_found"],
    ["user", OWNER_ID, "closed", "already_closed"],
    ["agent", OTHER_USER_ID, "closed", "already_closed"],
  ] as const)(
    "%s (%s) closing a %s ticket → %s",
    (appRole, sub, status, expected) => {
      const ticket = makeTicket({ status: status as TicketStatus });
      expect(getCloseDecision(ticket, { sub, appRole })).toBe(expected);
    },
  );
});

// D-03: agents/admins edit anything; a user edits their own ticket, not once
// it's closed, and can only change the status to closed. Someone else's ticket
// is "not_found" for a user (D-29).
describe("getEditDecision", () => {
  it.each([
    // [permission level, caller, ticket status, changes, expected]
    ["agent", OTHER_USER_ID, "open", { status: "in_progress" }, "ok"],
    ["admin", OTHER_USER_ID, "closed", { status: "in_progress" }, "ok"],
    ["agent", OTHER_USER_ID, "closed", { title: "New" }, "ok"],
    ["user", OWNER_ID, "open", { title: "New", priority: "high" }, "ok"],
    ["user", OWNER_ID, "resolved", { description: "More detail" }, "ok"],
    ["user", OWNER_ID, "open", { status: "closed" }, "ok"],
    ["user", OTHER_USER_ID, "open", { title: "New" }, "not_found"],
    // Visibility is checked first, so a stranger can't learn it's closed
    ["user", OTHER_USER_ID, "closed", { title: "New" }, "not_found"],
    ["user", OWNER_ID, "closed", { title: "New" }, "ticket_closed"],
    ["user", OWNER_ID, "open", { status: "in_progress" }, "status_not_allowed"],
    ["user", OWNER_ID, "resolved", { status: "open" }, "status_not_allowed"],
  ] as const)(
    "%s (%s) on a %s ticket changing %o → %s",
    (appRole, sub, status, changes, expected) => {
      const ticket = makeTicket({ status: status as TicketStatus });
      expect(getEditDecision(ticket, { sub, appRole }, changes)).toBe(expected);
    },
  );
});

// D-31: only agents/admins assign, and only to agents/admins. Someone else's
// ticket is "not_found" for a user (D-29), checked before anything else.
describe("getAssignDecision", () => {
  const agent = { perm_level: "agent" };
  const admin = { perm_level: "admin" };
  const user = { perm_level: "user" };

  it.each([
    // [caller level, caller, ticket status, assignee, expected]
    ["agent", OTHER_USER_ID, "open", agent, "ok"],
    ["admin", OTHER_USER_ID, "in_progress", admin, "ok"],
    ["agent", OTHER_USER_ID, "open", null, "ok"], // unassign
    ["agent", OTHER_USER_ID, "closed", agent, "ok"], // D-35: staff can assign closed tickets
    ["agent", OTHER_USER_ID, "open", user, "invalid_assignee"],
    ["admin", OTHER_USER_ID, "open", "missing", "invalid_assignee"],
    // A user can see their own ticket but can't assign it, not even to staff
    ["user", OWNER_ID, "open", agent, "forbidden"],
    ["user", OWNER_ID, "open", null, "forbidden"],
    // Visibility first: a stranger can't learn anything about the assignee check
    ["user", OTHER_USER_ID, "open", user, "not_found"],
    ["user", OTHER_USER_ID, "open", agent, "not_found"],
  ] as const)(
    "%s (%s) on a %s ticket assigning %o → %s",
    (appRole, sub, status, assignee, expected) => {
      const ticket = makeTicket({ status: status as TicketStatus });
      expect(getAssignDecision(ticket, { sub, appRole }, assignee)).toBe(
        expected,
      );
    },
  );
});

// D-15: a priority change recalculates deadlines from the moment of the change.
describe("getSlaDeadlines", () => {
  const urgent = {
    id: "urgent-policy",
    first_response_minutes: 30,
    resolution_minutes: 240,
  };
  const changedAt = new Date("2026-12-02T10:00:00Z");

  it("counts both deadlines from the change when there's been no response yet", () => {
    expect(getSlaDeadlines(urgent, changedAt, false)).toEqual({
      slaPolicyId: "urgent-policy",
      responseDueAt: new Date("2026-12-02T10:30:00Z"),
      resolutionDueAt: new Date("2026-12-02T14:00:00Z"),
    });
  });

  it("only moves the resolution deadline once the ticket has been responded to", () => {
    expect(getSlaDeadlines(urgent, changedAt, true)).toEqual({
      slaPolicyId: "urgent-policy",
      responseDueAt: null,
      resolutionDueAt: new Date("2026-12-02T14:00:00Z"),
    });
  });
});
