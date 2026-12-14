import { describe, expect, it } from "vitest";
import {
  compareBySla,
  countBySlaState,
  formatSlaDuration,
  getSlaInfo,
  type SlaInput,
} from "@/common/sla";

const NOW = Date.parse("2026-12-13T12:00:00Z");
const MIN = 60_000;
const at = (offsetMinutes: number) =>
  new Date(NOW + offsetMinutes * MIN).toISOString();

// A high-priority-like ticket: 120 min response window, 480 min resolution window
function ticket(overrides: Partial<SlaInput> = {}): SlaInput {
  return {
    status: "open",
    first_responded_at: null,
    response_due_at: at(60),
    resolution_due_at: at(400),
    first_response_minutes: 120,
    resolution_minutes: 480,
    ...overrides,
  };
}

describe("getSlaInfo: state", () => {
  it.each([
    // [case, overrides, expected state]
    ["resolved status", { status: "resolved" }, "resolved"],
    ["closed status", { status: "closed" }, "resolved"],
    ["resolved even if overdue", { status: "resolved", response_due_at: at(-60) }, "resolved"],
    ["deadline passed", { response_due_at: at(-1) }, "overdue"],
    ["deadline exactly now", { response_due_at: at(0) }, "overdue"],
    ["under 25% left (29 of 120 min)", { response_due_at: at(29) }, "due_soon"],
    ["exactly 25% left (30 of 120 min)", { response_due_at: at(30) }, "on_schedule"],
    ["plenty left", { response_due_at: at(100) }, "on_schedule"],
    ["pending keeps running (D-21)", { status: "pending", response_due_at: at(-5) }, "overdue"],
    ["no deadline", { response_due_at: null }, "on_schedule"],
    ["no window length: never due_soon", { response_due_at: at(1), first_response_minutes: null }, "on_schedule"],
  ] as const)("%s → %s", (_case, overrides, expected) => {
    expect(getSlaInfo(ticket(overrides), NOW).state).toBe(expected);
  });
});

describe("getSlaInfo: which deadline (D-20)", () => {
  it.each([
    ["not responded → response", { first_responded_at: null }, "response", at(60)],
    ["responded → resolution", { first_responded_at: at(-10) }, "resolution", at(400)],
  ] as const)("%s", (_case, overrides, target, due) => {
    const info = getSlaInfo(ticket(overrides), NOW);
    expect(info.target).toBe(target);
    expect(info.dueAt).toBe(Date.parse(due));
  });

  it("uses the resolution window once responded", () => {
    // 119 of 480 min left is under 25% (120 min). Against the 120 min response
    // window it would be on schedule, so this proves the resolution window is used.
    const info = getSlaInfo(
      ticket({ first_responded_at: at(-10), resolution_due_at: at(119) }),
      NOW,
    );
    expect(info.state).toBe("due_soon");
  });
});

describe("getSlaInfo: fractionUsed", () => {
  it.each([
    ["half used", at(60), 0.5],
    ["just started", at(120), 0],
    ["overdue caps at 1", at(-30), 1],
    ["deadline beyond window caps at 0", at(200), 0],
  ] as const)("%s", (_case, due, expected) => {
    expect(getSlaInfo(ticket({ response_due_at: due }), NOW).fractionUsed).toBe(
      expected,
    );
  });

  it("is null without a window length", () => {
    expect(
      getSlaInfo(ticket({ first_response_minutes: null }), NOW).fractionUsed,
    ).toBeNull();
  });
});

describe("compareBySla", () => {
  it("orders overdue, then soonest, then no deadline, then resolved", () => {
    const resolved = ticket({ status: "resolved", response_due_at: at(-500) });
    const noDeadline = ticket({ response_due_at: null });
    const later = ticket({ response_due_at: at(100) });
    const overdue = ticket({ response_due_at: at(-20) });
    const soon = ticket({ response_due_at: at(10) });

    const sorted = [resolved, noDeadline, later, overdue, soon].sort(
      compareBySla,
    );
    expect(sorted).toEqual([overdue, soon, later, noDeadline, resolved]);
  });
});

describe("countBySlaState", () => {
  it.each([
    // [case, tickets, expected counts]
    ["no tickets", [], { overdue: 0, due_soon: 0, on_schedule: 0, resolved: 0 }],
    [
      "one of each, closed counts as resolved (D-27)",
      [
        ticket({ response_due_at: at(-5) }),
        ticket({ response_due_at: at(10) }),
        ticket({ response_due_at: at(100) }),
        ticket({ status: "closed" }),
      ],
      { overdue: 1, due_soon: 1, on_schedule: 1, resolved: 1 },
    ],
    [
      "no deadline counts as on schedule",
      [ticket({ response_due_at: null }), ticket({ response_due_at: at(-1) })],
      { overdue: 1, due_soon: 0, on_schedule: 1, resolved: 0 },
    ],
  ] as const)("%s", (_case, tickets, expected) => {
    expect(countBySlaState([...tickets], NOW)).toEqual(expected);
  });
});

describe("formatSlaDuration", () => {
  it.each([
    [0, "0m 00s"],
    [41 * MIN + 9_000, "41m 09s"],
    [2 * 60 * MIN + 48 * MIN, "2h 48m"],
    [-(1 * 60 * MIN + 5 * MIN), "1h 05m"],
    [3 * 24 * 60 * MIN + 4 * 60 * MIN, "3d 4h"],
  ])("%i ms → %s", (ms, expected) => {
    expect(formatSlaDuration(ms)).toBe(expected);
  });
});
