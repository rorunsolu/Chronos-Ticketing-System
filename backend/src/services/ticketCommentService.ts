import { supabasePool, withTransaction } from "../db.js";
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
