import type { PoolClient } from "pg";
import { supabasePool } from "../db";

export type TicketHistoryEntry = {
  id: string;
  ticket_id: string;
  actor_id: string;
  actor_name: string;
  actor_perm_level: string;
  action_type: ticketHistoryAction;
  created_at: string;
  changed_fields: Record<string, unknown> | null;
};

export type TicketHistoryInsert = Omit<
  TicketHistoryEntry,
  "id" | "created_at"
> & {
  changed_fields?: Record<string, unknown> | null;
  // The omitted fields are handled/filled by the DB
  // FIXME:A change of fields isnt required to create a history???? Nah that aint right I need to
  // FIXME: make a new migration to make it NOT NULL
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

export async function getTicketHistoryByTicketId(ticketId: string) {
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
    changedFields?: Record<string, unknown> | null;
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
    [ticketId, data.actionType, data.changedFields ?? null, actorId],
  );
  return result.rows[0] as TicketHistoryEntry;
}
