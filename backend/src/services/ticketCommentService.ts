import { supabasePool, withTransaction } from "../db.js";
import { getVisibleTicket, type Actor } from "./ticketAccess.js";
import { createTicketHistoryEntry } from "./ticketHistoryService.js";

export type TicketComment = {
  id: string;
  ticket_id: string;
  created_at: string;
  message: string;
  created_by: string;
};

// What the comments list returns: the comment plus its author's current name
export type TicketCommentWithAuthor = TicketComment & {
  author_name: string | null;
};

// Returns undefined if the ticket doesn't exist or the actor can't see it (D-29).
// Anyone who can see a ticket can comment, in any status (D-30).
export async function createComment(
  actor: Actor,
  data: { message: string; ticketId: string },
) {
  const { message, ticketId } = data;
  const createdById = actor.sub;

  // Comment + its "commented" history entry are saved together (D-02)
  return withTransaction(async (client) => {
    const ticket = await getVisibleTicket(client, ticketId, actor);
    if (!ticket) return undefined;

    const result = await client.query(
      `
        INSERT INTO public.ticket_comments (ticket_id, message, created_by)
        VALUES ($1, $2, $3)
        RETURNING *
      `,
      [ticketId, message, createdById],
    );
    const comment = result.rows[0] as TicketComment;

    // D-19: store the ID (to link to the comment) and the text (survives edits/deletes)
    await createTicketHistoryEntry(client, ticketId, createdById, {
      actionType: "commented",
      changedFields: { comment_id: comment.id, message: comment.message },
    });

    return comment;
  });
}

// Returns undefined if the ticket doesn't exist or the actor can't see it (D-29)
export async function getCommentsByTicketId(ticketId: string, actor: Actor) {
  const ticket = await getVisibleTicket(supabasePool, ticketId, actor);
  if (!ticket) return undefined;

  // Getting all comments for this specific ticket regardless of who made the comments.
  // LEFT JOIN adds the author's name from users; LEFT (not INNER) keeps the comment
  // even if no users row matches, in which case author_name is NULL.
  const result = await supabasePool.query(
    `
      SELECT c.*, u.name AS author_name
      FROM public.ticket_comments c
      LEFT JOIN public.users u ON u.id = c.created_by
      WHERE c.ticket_id = $1
      ORDER BY c.created_at DESC
    `,
    [ticketId],
  );
  return result.rows as TicketCommentWithAuthor[];
}
