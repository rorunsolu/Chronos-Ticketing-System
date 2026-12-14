import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";
import type { TicketListRow } from "@/common/types";
import SlaHealth from "@/components/SlaHealth";

// Deadlines are set relative to when the story loads, with wide margins
// (hours, not seconds) so a ticket can't change bucket while a test runs.
const HOUR = 3_600_000;
const loadedAt = Date.now();

type TicketOptions = {
  status?: TicketListRow["status"];
  // Hours until the response deadline; negative = overdue, null = no SLA policy
  hoursLeft: number | null;
};

// 24h response window, so "due soon" means under 6h left (D-22: 25% of the window)
function makeTicket(
  id: number,
  { status = "open", hoursLeft }: TicketOptions,
): TicketListRow {
  const iso = (ms: number) => new Date(ms).toISOString();
  return {
    id: `00000000-0000-0000-0000-${String(id).padStart(12, "0")}`,
    title: `Example ticket ${id}`,
    description: "",
    status,
    priority: "medium",
    assigned_to: null,
    assignee_name: null,
    created_by: "00000000-0000-0000-0000-000000000000",
    created_at: iso(loadedAt - 2 * HOUR),
    updated_at: iso(loadedAt - 2 * HOUR),
    sla_policy_id: hoursLeft === null ? null : "sla-medium",
    first_responded_at: null,
    response_due_at: hoursLeft === null ? null : iso(loadedAt + hoursLeft * HOUR),
    resolution_due_at: null,
    requester_name: "Example requester",
    first_response_minutes: hoursLeft === null ? null : 24 * 60,
    resolution_minutes: null,
    last_comment_at: null,
    last_comment_perm_level: null,
  };
}

const meta = {
  title: "Dashboard/SlaHealth",
  component: SlaHealth,
  parameters: { layout: "padded" },
} satisfies Meta<typeof SlaHealth>;

export default meta;
type Story = StoryObj<typeof meta>;

// The health bar's aria-label lists the counts, so the tests read it back
const summaryLabel = (overdue: number, dueSoon: number, onSchedule: number) =>
  `${overdue} overdue, ${dueSoon} due soon, ${onSchedule} on schedule`;

export const Mixed: Story = {
  args: {
    tickets: [
      makeTicket(1, { hoursLeft: -3 }),
      makeTicket(2, { hoursLeft: -1 }),
      makeTicket(3, { hoursLeft: 2 }),
      makeTicket(4, { hoursLeft: 12 }),
      makeTicket(5, { hoursLeft: 20 }),
      // No SLA policy: nothing to be late for, so it counts as on schedule
      makeTicket(6, { hoursLeft: null }),
      // Resolved tickets aren't shown until there's a backend count (D-37)
      makeTicket(7, { status: "resolved", hoursLeft: -5 }),
    ],
  },
  play: async ({ canvas }) => {
    await expect(
      canvas.getByRole("img", { name: summaryLabel(2, 1, 3) }),
    ).toBeInTheDocument();
  },
};

export const AllOnSchedule: Story = {
  args: {
    tickets: [
      makeTicket(1, { hoursLeft: 10 }),
      makeTicket(2, { hoursLeft: 18 }),
      makeTicket(3, { hoursLeft: 23 }),
    ],
  },
  play: async ({ canvas }) => {
    await expect(
      canvas.getByRole("img", { name: summaryLabel(0, 0, 3) }),
    ).toBeInTheDocument();
  },
};

// No active tickets: the bar shows a single grey track instead of segments
export const Empty: Story = {
  args: { tickets: [] },
  play: async ({ canvas }) => {
    await expect(
      canvas.getByRole("img", { name: summaryLabel(0, 0, 0) }),
    ).toBeInTheDocument();
  },
};

// Resolved and closed tickets are left out of every bucket (D-27, D-37)
export const OnlyFinishedTickets: Story = {
  args: {
    tickets: [
      makeTicket(1, { status: "resolved", hoursLeft: -2 }),
      makeTicket(2, { status: "closed", hoursLeft: 5 }),
    ],
  },
  play: async ({ canvas }) => {
    await expect(
      canvas.getByRole("img", { name: summaryLabel(0, 0, 0) }),
    ).toBeInTheDocument();
  },
};
