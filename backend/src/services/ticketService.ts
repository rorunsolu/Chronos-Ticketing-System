import { supabasePool, withTransaction } from "../db.js";
import {
  canViewTicket,
  isStaff,
  isStaffLevel,
  type Actor,
} from "./ticketAccess.js";
import {
  assignmentChange,
  createTicketHistoryEntry,
  fieldChange,
  getActionTypeForChange,
  type EditableTicketField,
  type UserRef,
} from "./ticketHistoryService.js";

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

// What the read endpoints return: the ticket row plus the assignee's name,
// so the UI doesn't need a users lookup. null when unassigned (or the assignee has no name).
export type TicketWithAssignee = Ticket & { assignee_name: string | null };

// GET /api/tickets/:id: also has the creator's name. Keep in sync with TicketDetail
// in frontend/src/common/types.ts.
export type TicketDetail = TicketWithAssignee & { requester_name: string | null };

// One row of GET /api/tickets (the dashboard table, DASHBOARD_REQUIREMENTS.md §7).
// Keep in sync with TicketListRow in frontend/src/common/types.ts.
export type TicketListRow = TicketDetail & {
  // SLA window lengths from the ticket's policy, for "% used" (window start = deadline − duration).
  // null if the ticket has no policy.
  first_response_minutes: number | null;
  resolution_minutes: number | null;
  // Latest comment, for "last activity" and Awaiting reply. null when there are no comments.
  last_comment_at: string | null;
  last_comment_perm_level: PermLevel | null;
};

type PermLevel = "user" | "agent" | "admin";

// TODO: Unified type file across backlend and frontend?
// TODO: Check the default priotiry stuff and see if it makes sense across both FE and BE

// D-03: agents/admins get every ticket, a user only the ones they created.
// $2 is true for staff, which makes the whole WHERE true for every row. For a user
// it's false, so only `created_by = $1` decides. Same rule as canViewTicket.
// LEFT JOIN keeps unassigned tickets (assigned_to NULL matches no user, so
// assignee_name comes back NULL); a plain JOIN would drop them.
// The same goes for the requester and the SLA policy joins.
// LEFT JOIN LATERAL runs the subquery once per ticket and can refer to `t`: it picks
// that ticket's newest comment (ORDER BY ... LIMIT 1) plus its author's perm_level.
// ON true keeps tickets with no comments; their last_comment_* columns are NULL.
export async function getVisibleTickets(actor: Actor) {
  const result = await supabasePool.query<TicketListRow>(
    `
      SELECT
        t.*,
        a.name AS assignee_name,
        r.name AS requester_name,
        p.first_response_minutes,
        p.resolution_minutes,
        lc.created_at AS last_comment_at,
        lc.perm_level AS last_comment_perm_level
      FROM public.tickets t
      LEFT JOIN public.users a ON a.id = t.assigned_to
      LEFT JOIN public.users r ON r.id = t.created_by
      LEFT JOIN public.sla_policies p ON p.id = t.sla_policy_id
      LEFT JOIN LATERAL (
        SELECT c.created_at, u.perm_level
        FROM public.ticket_comments c
        LEFT JOIN public.users u ON u.id = c.created_by
        WHERE c.ticket_id = t.id
        ORDER BY c.created_at DESC
        LIMIT 1
      ) lc ON true
      WHERE t.created_by = $1 OR $2::boolean
      ORDER BY t.created_at DESC
    `,
    [actor.sub, isStaff(actor)],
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

// undefined if it doesn't exist or the actor can't see it (D-29: both are a 404).
// users is joined twice under different aliases: `a` is the assignee, `r` the requester.
export async function getTicketById(
  id: string,
  actor: Actor,
): Promise<TicketDetail | undefined> {
  const result = await supabasePool.query<TicketDetail>(
    `
      SELECT t.*, a.name AS assignee_name, r.name AS requester_name
      FROM public.tickets t
      LEFT JOIN public.users a ON a.id = t.assigned_to
      LEFT JOIN public.users r ON r.id = t.created_by
      WHERE t.id = $1
    `,
    [id],
  );
  const ticket = result.rows[0];
  return ticket && canViewTicket(ticket, actor) ? ticket : undefined;
}

// D-03 editing rules. `changes` should only hold fields that actually change.
// Agents/admins can edit any ticket. A user can only edit their own ticket,
// not once it's closed, and the only status change they can make is closing it.
// A ticket the actor can't see is "not_found" (D-29), checked first so the
// other answers never reveal anything about it.
export type EditDecision =
  | "ok"
  | "not_found"
  | "ticket_closed"
  | "status_not_allowed";

export function getEditDecision(
  ticket: Ticket,
  actor: Actor,
  changes: Partial<Pick<Ticket, EditableTicketField>>,
): EditDecision {
  if (!canViewTicket(ticket, actor)) return "not_found";
  if (isStaff(actor)) return "ok";
  if (ticket.status === "closed") return "ticket_closed";
  if (changes.status !== undefined && changes.status !== "closed") {
    return "status_not_allowed";
  }
  return "ok";
}

// D-17: agents/admins can close any ticket; a user can close tickets they created.
// Everyone who can see a ticket can close it, so "can't close" is just "not_found" (D-29).
export type CloseDecision = "ok" | "not_found" | "already_closed";

export function getCloseDecision(ticket: Ticket, actor: Actor): CloseDecision {
  if (!canViewTicket(ticket, actor)) return "not_found";
  if (ticket.status === "closed") return "already_closed";
  return "ok";
}

// D-31: only agents/admins can assign or unassign, and the assignee must be an
// agent/admin. Order matters: visibility first (D-29), then the caller, then the
// assignee, so a refusal never reveals more than the caller is allowed to know.
// Staff can assign closed tickets too, like any other staff edit (D-35).
export type AssignDecision =
  | "ok"
  | "not_found"
  | "forbidden"
  | "invalid_assignee";

// `assignee`: null = unassign, "missing" = the given ID matched no user
export function getAssignDecision(
  ticket: Ticket,
  actor: Actor,
  assignee: { perm_level: string } | null | "missing",
): AssignDecision {
  if (!canViewTicket(ticket, actor)) return "not_found";
  if (!isStaff(actor)) return "forbidden";
  if (assignee === null) return "ok";
  if (assignee === "missing" || !isStaffLevel(assignee.perm_level)) {
    return "invalid_assignee";
  }
  return "ok";
}

export type SlaPolicy = {
  id: string;
  first_response_minutes: number;
  resolution_minutes: number;
};

export type SlaDeadlines = {
  slaPolicyId: string;
  responseDueAt: Date | null; // null = keep the current response_due_at
  resolutionDueAt: Date;
};

const MINUTE_MS = 60 * 1000;

// D-15 (and D-09 on reopen): deadlines count from `from`, usually now.
// Once the ticket has had its first response, that target is met, so only the
// resolution deadline moves.
export function getSlaDeadlines(
  policy: SlaPolicy,
  from: Date,
  alreadyResponded: boolean,
): SlaDeadlines {
  return {
    slaPolicyId: policy.id,
    responseDueAt: alreadyResponded
      ? null
      : new Date(from.getTime() + policy.first_response_minutes * MINUTE_MS),
    resolutionDueAt: new Date(
      from.getTime() + policy.resolution_minutes * MINUTE_MS,
    ),
  };
}

export type UpdateTicketResult =
  | { ok: true; ticket: Ticket }
  | { ok: false; reason: "not_found" | Exclude<EditDecision, "ok"> };

// Updates the ticket and writes one history entry per changed field, all in
// one transaction (D-02, D-04). Permissions follow D-03 (getEditDecision).
export async function updateTicket(
  id: string,
  actor: Actor,
  data: Partial<Pick<Ticket, EditableTicketField>>,
): Promise<UpdateTicketResult> {
  return withTransaction(async (client) => {
    // FOR UPDATE locks this row until COMMIT, so two simultaneous edits can't
    // both read the same "before" values and log conflicting history.
    // No created_by filter: getEditDecision decides who may edit it.
    const existing = await client.query<Ticket>(
      `
        SELECT *
        FROM public.tickets
        WHERE id = $1
        FOR UPDATE
      `,
      [id],
    );
    const before = existing.rows[0];
    if (!before) return { ok: false, reason: "not_found" };

    const changedFields = EDITABLE_FIELDS.filter(
      (field) => data[field] !== undefined && data[field] !== before[field],
    );
    const changes = Object.fromEntries(
      changedFields.map((field) => [field, data[field]]),
    ) as Partial<Pick<Ticket, EditableTicketField>>;

    const decision = getEditDecision(before, actor, changes);
    if (decision !== "ok") return { ok: false, reason: decision };

    if (changedFields.length === 0) return { ok: true, ticket: before }; // nothing to save or log

    // D-15: a priority change moves the ticket onto the new priority's SLA policy,
    // with deadlines counted from now. null values below mean "leave as is".
    let sla: SlaDeadlines | null = null;
    if (changes.priority !== undefined) {
      const policy = await client.query<SlaPolicy>(
        `
          SELECT id, first_response_minutes, resolution_minutes
          FROM public.sla_policies
          WHERE priority = $1
        `,
        [changes.priority],
      );
      if (!policy.rows[0]) {
        // Throwing rolls the whole transaction back
        throw new Error(`No SLA policy for priority "${changes.priority}"`);
      }
      sla = getSlaDeadlines(
        policy.rows[0],
        new Date(),
        before.first_responded_at !== null,
      );
    }

    // COALESCE($n, column) keeps the current value when $n is NULL,
    // so one statement handles any combination of changed fields.
    const updated = await client.query<Ticket>(
      `
        UPDATE public.tickets
        SET
          title = COALESCE($1, title),
          description = COALESCE($2, description),
          status = COALESCE($3, status),
          priority = COALESCE($4, priority),
          sla_policy_id = COALESCE($5, sla_policy_id),
          response_due_at = COALESCE($6, response_due_at),
          resolution_due_at = COALESCE($7, resolution_due_at),
          updated_at = NOW()
        WHERE id = $8
        RETURNING *
      `,
      [
        changes.title,
        changes.description,
        changes.status,
        changes.priority,
        sla?.slaPolicyId,
        sla?.responseDueAt,
        sla?.resolutionDueAt,
        id,
      ],
    );

    // changed_fields shape: { [field]: { from, to } } (D-19)
    for (const field of changedFields) {
      await createTicketHistoryEntry(client, id, actor.sub, {
        actionType: getActionTypeForChange(field, before[field], data[field]),
        changedFields: fieldChange(field, before[field], data[field]!),
      });
    }

    return { ok: true, ticket: updated.rows[0]! }; // row is locked, so the UPDATE always returns it
  });
}

export type CloseTicketResult =
  | { ok: true; ticket: Ticket }
  | { ok: false; reason: "not_found" | Exclude<CloseDecision, "ok"> };

// Closes the ticket and logs a `closed` history entry in one transaction (D-02, D-17).
export async function closeTicket(
  id: string,
  actor: Actor,
): Promise<CloseTicketResult> {
  return withTransaction(async (client) => {
    const existing = await client.query<Ticket>(
      `
        SELECT *
        FROM public.tickets
        WHERE id = $1
        FOR UPDATE
      `,
      [id],
    );
    const before = existing.rows[0];
    if (!before) return { ok: false, reason: "not_found" };

    const decision = getCloseDecision(before, actor);
    if (decision !== "ok") return { ok: false, reason: decision };

    const updated = await client.query<Ticket>(
      `
        UPDATE public.tickets
        SET status = 'closed', updated_at = NOW()
        WHERE id = $1
        RETURNING *
      `,
      [id],
    );

    await createTicketHistoryEntry(client, id, actor.sub, {
      actionType: "closed",
      changedFields: fieldChange("status", before.status, "closed"),
    });

    return { ok: true, ticket: updated.rows[0]! }; // row is locked, so the UPDATE always returns it
  });
}

export type AssignTicketResult =
  | { ok: true; ticket: TicketWithAssignee }
  | { ok: false; reason: Exclude<AssignDecision, "ok"> };

// Sets or clears the assignee and logs one history entry, in one transaction
// (D-02, D-19, D-31). `assigneeId` null = unassign.
export async function assignTicket(
  id: string,
  actor: Actor,
  assigneeId: string | null,
): Promise<AssignTicketResult> {
  return withTransaction(async (client) => {
    // Loads the ticket with its current assignee's name (the history `from`).
    // `FOR UPDATE OF t` locks only the ticket row: Postgres refuses a plain
    // FOR UPDATE here because it can't lock the "missing" side of a LEFT JOIN
    // (an unassigned ticket has no users row to lock).
    const existing = await client.query<TicketWithAssignee>(
      `
        SELECT t.*, a.name AS assignee_name
        FROM public.tickets t
        LEFT JOIN public.users a ON a.id = t.assigned_to
        WHERE t.id = $1
        FOR UPDATE OF t
      `,
      [id],
    );
    const before = existing.rows[0];
    if (!before) return { ok: false, reason: "not_found" };

    let assignee: { id: string; name: string | null; perm_level: string } | null =
      null;
    if (assigneeId !== null) {
      const found = await client.query<{
        id: string;
        name: string | null;
        perm_level: string;
      }>(
        `
          SELECT id, name, perm_level
          FROM public.users
          WHERE id = $1
        `,
        [assigneeId],
      );
      assignee = found.rows[0] ?? null;
    }

    const decision = getAssignDecision(
      before,
      actor,
      assigneeId === null ? null : (assignee ?? "missing"),
    );
    if (decision !== "ok") return { ok: false, reason: decision };

    // Same assignee as now: nothing to save or log
    if (assigneeId === before.assigned_to) return { ok: true, ticket: before };

    const updated = await client.query<Ticket>(
      `
        UPDATE public.tickets
        SET assigned_to = $1, updated_at = NOW()
        WHERE id = $2
        RETURNING *
      `,
      [assigneeId, id],
    );

    // Names are snapshotted like actor_name (D-16), so history shows who was
    // assigned at the time. NOT NULL isn't enforced on users.name, hence 'Unknown'.
    const from: UserRef | null = before.assigned_to
      ? { id: before.assigned_to, name: before.assignee_name ?? "Unknown" }
      : null;
    const to: UserRef | null = assignee
      ? { id: assignee.id, name: assignee.name ?? "Unknown" }
      : null;
    await createTicketHistoryEntry(client, id, actor.sub, assignmentChange(from, to));

    return {
      ok: true,
      ticket: { ...updated.rows[0]!, assignee_name: assignee?.name ?? null }, // row is locked, so the UPDATE always returns it
    };
  });
}
