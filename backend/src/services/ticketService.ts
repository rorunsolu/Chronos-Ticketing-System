import { supabasePool, withTransaction } from "../db";
import {
  createTicketHistoryEntry,
  fieldChange,
  getActionTypeForChange,
  type EditableTicketField,
} from "./ticketHistoryService";

const EDITABLE_FIELDS: EditableTicketField[] = [
  "title",
  "description",
  "status",
  "priority",
];

export type Ticket = {
  id: string;
  title: string;
  description: string;

  status: TicketStatus;
  priority: TicketPriority;

  assigned_to: string | null;

  created_by: string;
  created_at: string;
  updated_at: string;

  sla_policy_id: string | null;

  first_responded_at: string | null;
  response_due_at: string | null;
  resolution_due_at: string | null;
};

export type TicketStatus =
  | "open"
  | "in_progress"
  | "pending"
  | "resolved"
  | "closed";

export type TicketPriority = "low" | "medium" | "high" | "urgent";

// TODO: Unified type file across backlend and frontend?
// TODO: Check the default priotiry stuff and see if it makes sense across both FE and BE

export async function getTicketsForUser(createdById: string) {
  const result = await supabasePool.query(
    ` SELECT * FROM public.tickets WHERE created_by = $1 ORDER BY created_at DESC `,
    [createdById],
  );
  return result.rows;
}

// User can either choose a priority or leave it blank and the default will be medium
// The data needed from the user is still limited to title, description and the priority if they choose to set one

export async function createTicket(
  createdById: string,
  data: { title: string; description: string; priority?: TicketPriority },
) {
  const priority = data.priority || "medium";

  // Ticket + its "created" history entry are saved together (D-02)
  return withTransaction(async (client) => {
    const result = await client.query(
      `
      INSERT INTO public.tickets (
        created_by,
        title,
        description,
        priority,
        sla_policy_id,
        response_due_at,
        resolution_due_at
      )
      SELECT
        $1,
        $2,
        $3,
        $4::ticket_priority,
        sla.id,
        NOW() + (sla.first_response_minutes * INTERVAL '1 minute'),
        NOW() + (sla.resolution_minutes * INTERVAL '1 minute')
      FROM public.sla_policies sla
      WHERE sla.priority = $4::ticket_priority 
      RETURNING *
    `,
      [createdById, data.title, data.description, priority],
    );
    const ticket = result.rows[0] as Ticket | undefined;

    // INSERT ... SELECT inserts nothing if no SLA policy matches the priority
    if (!ticket) return undefined;

    // D-19: `created` stores {} (starting values are on the ticket / later edits' `from`)
    await createTicketHistoryEntry(client, ticket.id, createdById, {
      actionType: "created",
      changedFields: {},
    });

    return ticket;
  });
}

export async function getTicketById(id: string, createdById: string) {
  const result = await supabasePool.query(
    `
      select *
      from public.tickets
      where id = $1 and created_by = $2
    `,
    [id, createdById],
  );
  return result.rows[0];
} // FIXME: This technically only gets tickets for the logged in user not all tickets in general

// Updates the ticket and writes one history entry per changed field, all in
// one transaction (D-02, D-04).
export async function updateTicket(
  id: string,
  actorId: string,
  data: Partial<Pick<Ticket, EditableTicketField>>,
) {
  return withTransaction(async (client) => {
    // FOR UPDATE locks this row until COMMIT, so two simultaneous edits can't
    // both read the same "before" values and log conflicting history.
    // Ownership check (created_by) unchanged for now; role-based access is D-03.
    const existing = await client.query<Ticket>(
      `
        SELECT *
        FROM public.tickets
        WHERE id = $1 AND created_by = $2
        FOR UPDATE
      `,
      [id, actorId],
    );
    const before = existing.rows[0];
    if (!before) return undefined; // controller turns this into a 404

    const changedFields = EDITABLE_FIELDS.filter(
      (field) => data[field] !== undefined && data[field] !== before[field],
    );
    if (changedFields.length === 0) return before; // nothing to save or log

    const updated = await client.query<Ticket>(
      `
        UPDATE public.tickets
        SET
          title = COALESCE($1, title),
          description = COALESCE($2, description),
          status = COALESCE($3, status),
          priority = COALESCE($4, priority),
          updated_at = NOW()
        WHERE id = $5
        RETURNING *
      `,
      [data.title, data.description, data.status, data.priority, id],
    );

    // changed_fields shape: { [field]: { from, to } } (D-19)
    for (const field of changedFields) {
      await createTicketHistoryEntry(client, id, actorId, {
        actionType: getActionTypeForChange(field, before[field], data[field]),
        changedFields: fieldChange(field, before[field], data[field]!),
      });
    }

    return updated.rows[0];
  });
}

export async function setStatus(id: string, status: string) {
  const result = await supabasePool.query(
    `
      update public.tickets
      set status = $1, updated_at = now()
      where id = $2
      returning *
    `,
    [status, id],
  );
  return result.rows[0];
}

export function canCLoseTicket(
  ticket: Ticket,
  user: { sub: string; appRole: string },
) {
  return (
    user.appRole === "admin" ||
    user.appRole === "agent" ||
    user.sub === ticket.created_by // this needn't be changed since the only "end-user" that can close a tiocket is the end-user that owns/created it
  );
}
