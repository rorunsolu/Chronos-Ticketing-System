import type { PermLevel, TicketStatus } from "@/common/types";

// UI copies of the backend's ticket rules, so the page only offers what the API
// will accept. The backend still enforces them (getEditDecision in ticketService.ts).

export const STATUS_OPTIONS: { value: TicketStatus; label: string }[] = [
  { value: "open", label: "Open" },
  { value: "in_progress", label: "In Progress" },
  { value: "pending", label: "Pending" },
  { value: "resolved", label: "Resolved" },
  { value: "closed", label: "Closed" },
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
