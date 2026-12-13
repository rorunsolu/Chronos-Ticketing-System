import type { Pool, PoolClient } from "pg";
import type { Ticket } from "./ticketService.js";

// Who can see which tickets (D-03, D-29). Lives on its own so the ticket, comment
// and history services can all use it without importing each other.

// The signed-in user, from requireAuth (req.user)
export type Actor = { sub: string; appRole: string | undefined };

// Takes a perm_level so it also works for users other than the caller (e.g. an assignee)
export function isStaffLevel(permLevel: string | undefined) {
  return permLevel === "agent" || permLevel === "admin";
}

export function isStaff(actor: Actor) {
  return isStaffLevel(actor.appRole);
}

// D-03: agents and admins see every ticket; a user sees only tickets they created.
export function canViewTicket(
  ticket: Pick<Ticket, "created_by">,
  actor: Actor,
): boolean {
  return isStaff(actor) || ticket.created_by === actor.sub;
}

// Loads a ticket if it exists and the actor can see it; otherwise undefined,
// which callers turn into a 404 (D-29) so the two cases look the same.
// Pass a transaction's `client` to run it inside that transaction.
export async function getVisibleTicket(
  db: Pool | PoolClient,
  id: string,
  actor: Actor,
): Promise<Ticket | undefined> {
  const result = await db.query<Ticket>(
    `
      SELECT *
      FROM public.tickets
      WHERE id = $1
    `,
    [id],
  );
  const ticket = result.rows[0];
  return ticket && canViewTicket(ticket, actor) ? ticket : undefined;
}
