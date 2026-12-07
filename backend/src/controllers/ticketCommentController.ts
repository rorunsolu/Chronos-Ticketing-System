import { Response } from "express";
import { AuthedRequest, getActor } from "../middleware/authMw.js";
import * as ticketCommentService from "../services/ticketCommentService.js";

export async function createComment(req: AuthedRequest, res: Response) {
  try {
    const message = req.body.message as string;
    const { ticketId } = req.params as { ticketId: string };

    if (!ticketId) {
      return res
        .status(400)
        .json({ message: "Ticket ID is required to create comment" });
    }

    const data = { message, ticketId };

    const comment = await ticketCommentService.createComment(
      getActor(req),
      data,
    );

    // Missing or not visible to this caller (D-29)
    if (!comment) {
      return res.status(404).json({ message: "Ticket not found" });
    }

    console.log("Comment created:", comment);
    res.status(201).json(comment);
  } catch (error) {
    console.log("Error creating comment:", error);
    res.status(500).json({ message: "Server error" });
  }
}

export async function getTicketComments(req: AuthedRequest, res: Response) {
  try {
    const { ticketId } = req.params as { ticketId: string };

    if (!ticketId) {
      return res
        .status(400)
        .json({ message: "Ticket ID is required to get comments" });
    }

    const comments = await ticketCommentService.getCommentsByTicketId(
      ticketId,
      getActor(req),
    );

    if (!comments) {
      return res.status(404).json({ message: "Ticket not found" });
    }

    res.json(comments);
  } catch (error) {
    console.error("Error getting ticket comments:", error);
    res.status(500).json({ message: "Server error" });
  }
}
