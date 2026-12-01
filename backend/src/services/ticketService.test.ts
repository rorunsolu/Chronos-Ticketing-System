import { describe, expect, it } from "vitest";
import { canCLoseTicket, type Ticket } from "./ticketService";

// D-17: agents and admins can close any ticket; a user can close tickets they created.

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

describe("canCLoseTicket", () => {
  const ticket = makeTicket();

  it.each(["agent", "admin"])("lets an %s close someone else's ticket", (role) => {
    expect(canCLoseTicket(ticket, { sub: OTHER_USER_ID, appRole: role })).toBe(
      true,
    );
  });

  it("lets a user close their own ticket", () => {
    expect(canCLoseTicket(ticket, { sub: OWNER_ID, appRole: "user" })).toBe(
      true,
    );
  });

  it("stops a user closing someone else's ticket", () => {
    expect(
      canCLoseTicket(ticket, { sub: OTHER_USER_ID, appRole: "user" }),
    ).toBe(false);
  });
});
