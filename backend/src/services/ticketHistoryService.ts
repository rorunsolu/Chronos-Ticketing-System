import type { PoolClient } from "pg";
import { supabasePool } from "../db.js";
import { getVisibleTicket, type Actor } from "./ticketAccess.js";
import type { Ticket, TicketPriority, TicketStatus } from "./ticketService.js";

// D-19: shape of ticket_history.changed_fields
export type FieldChange<T> = { from: T; to: T };
export type UserRef = { id: string; name: string };

export type ChangedFields =
  // Field edits: one field per entry (D-04)
  | { title: FieldChange<string> }
  | { description: FieldChange<string> }
  | { status: FieldChange<TicketStatus> } // status_changed, closed, reopened
  | { priority: FieldChange<TicketPriority> }
  | { assigned_to: FieldChange<UserRef | null> } // assigned, unassigned
  // Events that aren't a field edit
  | { comment_id: string; message: string } // commented
  | Record<string, never>; // created: {}

export type TicketHistoryEntry = {
  id: string;
  ticket_id: string;
  actor_id: string;
  actor_name: string;
  actor_perm_level: string;
  action_type: ticketHistoryAction;
  created_at: string;
  // Rows written before D-02 have an older flat shape, hence the Record fallback
  changed_fields: ChangedFields | Record<string, unknown>; // NOT NULL (D-05)
};

export type TicketHistoryInsert = Omit<
  TicketHistoryEntry,
  "id" | "created_at"
> & {
  // The omitted fields are filled by the DB; changed_fields defaults to {} (D-05)
  changed_fields?: ChangedFields;
};

export type ticketHistoryAction =
  | "created"
  | "updated"
  | "assigned"
  | "unassigned"
  | "status_changed"
  | "priority_changed"
  | "commented"
  | "closed"
  | "reopened";

export type EditableTicketField = "title" | "description" | "status" | "priority";

// D-04: one history entry per changed field, using the most specific action type
export function getActionTypeForChange(
  field: EditableTicketField,
  from: unknown,
  to: unknown,
): ticketHistoryAction {
  if (field === "status") {
    if (to === "closed") return "closed";
    if (from === "resolved" || from === "closed") return "reopened";
    return "status_changed";
  }
  if (field === "priority") return "priority_changed";
  return "updated"; // title, description
}

// Builds `{ [field]: { from, to } }`. TS widens a computed key to `string`,
// so the cast lives here once instead of at every call site.
export function fieldChange<F extends EditableTicketField>(
  field: F,
  from: Ticket[F],
  to: Ticket[F],
): ChangedFields {
  return { [field]: { from, to } } as ChangedFields;
}

// D-19/D-31: an assignment change is one entry. Reassigning A → B logs `assigned`
// with both sides; only moving to nobody logs `unassigned`.
export function assignmentChange(
  from: UserRef | null,
  to: UserRef | null,
): { actionType: ticketHistoryAction; changedFields: ChangedFields } {
  return {
    actionType: to === null ? "unassigned" : "assigned",
    changedFields: { assigned_to: { from, to } },
  };
}

// Returns undefined if the ticket doesn't exist or the actor can't see it (D-29)
export async function getTicketHistoryByTicketId(ticketId: string, actor: Actor) {
  const ticket = await getVisibleTicket(supabasePool, ticketId, actor);
  if (!ticket) return undefined;

  const result = await supabasePool.query(
    `
      SELECT *
      FROM public.ticket_history
      WHERE ticket_id = $1
      ORDER BY created_at DESC
    `,
    [ticketId],
  );

  return result.rows as TicketHistoryEntry[];
}

// Only called by other services, inside their transaction (D-02).
// `client` is the transaction's connection, so this insert is saved or rolled back
// together with the ticket update / comment that caused it.
export async function createTicketHistoryEntry(
  client: PoolClient,
  ticketId: string,
  actorId: string,
  data: {
    actionType: ticketHistoryAction;
    changedFields: ChangedFields; // use {} when there's nothing to store (D-05)
  },
) {
  // INSERT ... SELECT builds the new row from the actor's users row, so the
  // name and perm level snapshot (D-16) are looked up in the same query.
  // COALESCE swaps a NULL name for 'Unknown' because actor_name is NOT NULL.
  const result = await client.query(
    `
    INSERT INTO public.ticket_history
    (
      ticket_id,
      actor_id,
      actor_name,
      actor_perm_level,
      action_type,
      changed_fields
    )
    SELECT
      $1,
      u.id,
      COALESCE(u.name, 'Unknown'),
      u.perm_level,
      $2,
      $3
    FROM public.users u
    WHERE u.id = $4
    RETURNING *
    `,
    [ticketId, data.actionType, data.changedFields, actorId],
  );
  return result.rows[0] as TicketHistoryEntry;
}
