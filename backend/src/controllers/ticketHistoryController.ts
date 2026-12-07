import { Response } from "express";
import { AuthedRequest, getActor } from "../middleware/authMw.js";
import { getTicketHistoryByTicketId } from "../services/ticketHistoryService.js";

// History is only written by the backend services (D-02), so there's no create endpoint.

export async function getTicketHistory(req: AuthedRequest, res: Response) {
  try {
    const { ticketId } = req.params as { ticketId: string };

    if (!ticketId) {
      return res
        .status(400)
        .json({ message: "Ticket ID is required to get history" });
    }

    const history = await getTicketHistoryByTicketId(ticketId, getActor(req));

    // Missing or not visible to this caller (D-29)
    if (!history) {
      return res.status(404).json({ message: "Ticket not found" });
    }

    console.log("Ticket history for ID:", ticketId);
    return res.json(history);
  } catch (error) {
    console.error("Ticket history fetch error:", error);
    return res.status(500).json({ message: "Error fetching ticket history" });
  }
}
