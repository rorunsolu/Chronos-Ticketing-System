import { describe, expect, it } from "vitest";
import {
  assignmentChange,
  getActionTypeForChange,
} from "./ticketHistoryService.js";

// D-04: one history entry per changed field, with the most specific action type.

describe("getActionTypeForChange", () => {
  describe("status changes", () => {
    // it.each runs the same test once per row: [from, to, expected]
    it.each([
      // Normal progress through the workflow
      ["open", "in_progress", "status_changed"],
      ["in_progress", "pending", "status_changed"],
      ["pending", "resolved", "status_changed"],

      // Anything moving into "closed" logs "closed"
      ["open", "closed", "closed"],
      ["in_progress", "closed", "closed"],
      // This one matters: resolved → closed is a close, not a reopen
      ["resolved", "closed", "closed"],

      // Moving out of resolved/closed logs "reopened" (D-09)
      ["resolved", "in_progress", "reopened"],
      ["resolved", "open", "reopened"],
      ["closed", "in_progress", "reopened"],
      ["closed", "open", "reopened"],
    ])("%s → %s logs %s", (from, to, expected) => {
      expect(getActionTypeForChange("status", from, to)).toBe(expected);
    });
  });

  it("logs priority_changed for priority changes", () => {
    expect(getActionTypeForChange("priority", "low", "urgent")).toBe(
      "priority_changed",
    );
  });

  it.each(["title", "description"] as const)(
    "logs updated for %s changes (no specific action type)",
    (field) => {
      expect(getActionTypeForChange(field, "old", "new")).toBe("updated");
    },
  );
});

// D-19/D-31: one entry per assignment change, `{ assigned_to: { from, to } }`
describe("assignmentChange", () => {
  const alice = { id: "alice-id", name: "Alice" };
  const bob = { id: "bob-id", name: "Bob" };

  it.each([
    // [from, to, expected action type]
    [null, alice, "assigned"],
    // Reassigning is one `assigned` entry, not an unassign + assign pair
    [alice, bob, "assigned"],
    [alice, null, "unassigned"],
  ] as const)("%o → %o logs %s", (from, to, expected) => {
    expect(assignmentChange(from, to)).toEqual({
      actionType: expected,
      changedFields: { assigned_to: { from, to } },
    });
  });
});
