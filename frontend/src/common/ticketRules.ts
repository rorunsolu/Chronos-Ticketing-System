import type { PermLevel, TicketPriority, TicketStatus } from "@/common/types";

// UI copies of the backend's ticket rules, so the page only offers what the API
// will accept. The backend still enforces them (getEditDecision in ticketService.ts).

export const STATUS_OPTIONS: { value: TicketStatus; label: string }[] = [
  { value: "open", label: "Open" },
  { value: "in_progress", label: "In Progress" },
  { value: "pending", label: "Pending" },
  { value: "resolved", label: "Resolved" },
  { value: "closed", label: "Closed" },
];

// Most urgent first. `dot`/`text` are Tailwind classes for the dashboard table
// and its Priority filter.
export const PRIORITY_OPTIONS: {
  value: TicketPriority;
  label: string;
  dot: string;
  text?: string;
}[] = [
  {
    value: "urgent",
    label: "Urgent",
    dot: "bg-orange-500",
    text: "text-orange-600 dark:text-orange-400",
  },
  { value: "high", label: "High", dot: "bg-yellow-400" },
  { value: "medium", label: "Medium", dot: "bg-sky-500" },
  { value: "low", label: "Low", dot: "bg-slate-400" },
];

export function isStaff(permLevel: PermLevel | undefined) {
  return permLevel === "agent" || permLevel === "admin";
}

// D-03: agents/admins can set any status. A user can only close their ticket,
// so they see the current status plus "Closed". An unknown level (profile not
// loaded yet) gets the user's options, so nothing is offered that might be refused.
export function getSelectableStatuses(
  permLevel: PermLevel | undefined,
  currentStatus: TicketStatus,
): typeof STATUS_OPTIONS {
  if (isStaff(permLevel)) return STATUS_OPTIONS;
  return STATUS_OPTIONS.filter(
    (option) => option.value === currentStatus || option.value === "closed",
  );
}

// D-28 / DASHBOARD_REQUIREMENTS.md §4: a ticket is awaiting a reply when its latest
// comment is from a `user` (their current level), or it has no comments yet.
export function isAwaitingReply(ticket: {
  last_comment_perm_level: PermLevel | null;
}) {
  return (
    ticket.last_comment_perm_level === null ||
    ticket.last_comment_perm_level === "user"
  );
}
