import type {
  ChangedFields,
  TicketHistoryEntry,
  ticketHistoryAction,
} from "@/common/types";

// Turns a ticket_history row into text for the history list.
// changed_fields follows D-19; anything else (rows from before D-02) gets no detail line.

const ACTION_LABELS: Record<ticketHistoryAction, string> = {
  created: "created the ticket",
  updated: "updated the ticket",
  assigned: "assigned the ticket",
  unassigned: "unassigned the ticket",
  status_changed: "changed the status",
  priority_changed: "changed the priority",
  commented: "commented",
  closed: "closed the ticket",
  reopened: "reopened the ticket",
};

const FIELD_LABELS: Record<string, string> = {
  title: "Title",
  description: "Description",
  status: "Status",
  priority: "Priority",
  assigned_to: "Assignee",
};

const ENUM_LABELS: Record<string, string> = {
  open: "Open",
  in_progress: "In Progress",
  pending: "Pending",
  resolved: "Resolved",
  closed: "Closed",
  low: "Low",
  medium: "Medium",
  high: "High",
  urgent: "Urgent",
};

const MAX_TEXT_LENGTH = 60;

function truncate(text: string): string {
  return text.length > MAX_TEXT_LENGTH
    ? `${text.slice(0, MAX_TEXT_LENGTH - 1)}…`
    : text;
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isFieldChange(value: unknown): value is { from: unknown; to: unknown } {
  return isObject(value) && "from" in value && "to" in value;
}

// One side of a { from, to } pair
function formatValue(field: string, value: unknown): string {
  if (value === null || value === undefined || value === "") {
    return field === "assigned_to" ? "Unassigned" : "(empty)";
  }
  if (field === "assigned_to" && isObject(value)) {
    return typeof value.name === "string" ? value.name : "Unknown";
  }
  if (typeof value === "string") {
    const isEnumField = field === "status" || field === "priority";
    return (isEnumField && ENUM_LABELS[value]) || `"${truncate(value)}"`;
  }
  return String(value);
}

export function describeAction(action: ticketHistoryAction): string {
  return ACTION_LABELS[action] ?? action;
}

// e.g. ["Status: Open → Pending"] or ['"Restarted it, still broken"'].
// Returns [] when there's nothing to show (created, or an old-shape row).
export function describeChanges(
  changedFields: TicketHistoryEntry["changed_fields"] | null | undefined,
): string[] {
  if (!isObject(changedFields)) return [];
  const fields = changedFields as ChangedFields | Record<string, unknown>;

  // commented: { comment_id, message }
  if ("comment_id" in fields && typeof fields.message === "string") {
    return [`"${truncate(fields.message)}"`];
  }

  return Object.entries(fields)
    .filter(([, value]) => isFieldChange(value))
    .map(([field, value]) => {
      const { from, to } = value as { from: unknown; to: unknown };
      const label = FIELD_LABELS[field] ?? field;
      return `${label}: ${formatValue(field, from)} → ${formatValue(field, to)}`;
    });
}
