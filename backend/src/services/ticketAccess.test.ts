import { describe, expect, it } from "vitest";
import { canViewTicket } from "./ticketAccess.js";

const OWNER_ID = "owner-id";
const OTHER_USER_ID = "other-user-id";

// D-03: agents and admins see every ticket; a user sees only their own.
describe("canViewTicket", () => {
  it.each([
    // [permission level, caller, expected]
    ["user", OWNER_ID, true],
    ["user", OTHER_USER_ID, false],
    ["agent", OTHER_USER_ID, true],
    ["admin", OTHER_USER_ID, true],
    ["agent", OWNER_ID, true],
    // No users row (perm_level unknown) is treated like a user
    [undefined, OWNER_ID, true],
    [undefined, OTHER_USER_ID, false],
  ] as const)("%s (%s) → %s", (appRole, sub, expected) => {
    const ticket = { created_by: OWNER_ID };
    expect(canViewTicket(ticket, { sub, appRole })).toBe(expected);
  });
});
