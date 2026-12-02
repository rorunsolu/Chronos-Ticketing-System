import { supabasePool, withTransaction } from "../db";
import { createTicketHistoryEntry } from "./ticketHistoryService";

export type TicketComment = {
  id: string;
  ticket_id: string;
  created_at: string;
  message: string;
  created_by: string;
};

export async function createComment(
  createdById: string,
  data: { message: string; ticketId: string },
) {
  const { message, ticketId } = data;

  // Comment + its "commented" history entry are saved together (D-02)
  return withTransaction(async (client) => {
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

export async function getCommentsByTicketId(ticketId: string) {
  // Getting all comments for this specific ticket regardless of who made the comments
  const result = await supabasePool.query(
    `
      SELECT *
      FROM public.ticket_comments
      WHERE ticket_id = $1
      ORDER BY created_at DESC
    `,
    [ticketId],
  );
  return result.rows as TicketComment[];
}
