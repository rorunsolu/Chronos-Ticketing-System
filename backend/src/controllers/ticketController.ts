import { Response } from "express";
import { AuthedRequest, getActor } from "../middleware/authMw.js";
import * as ticketService from "../services/ticketService.js";

// D-03: agents/admins get every ticket, a user only their own
export async function getTickets(req: AuthedRequest, res: Response) {
  try {
    const tickets = await ticketService.getVisibleTickets(getActor(req));
    res.json(tickets);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Server error" });
  }
}

export async function createTicket(req: AuthedRequest, res: Response) {
  try {
    const createdById = req.user?.sub as string;
    const { title, description, priority } = req.body;
    const ticket = await ticketService.createTicket(createdById, {
      title,
      description,
      priority,
    });
    console.log("Ticket created:", ticket);
    res.status(201).json(ticket);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Server error" });
  }
}

export async function getTicketById(req: AuthedRequest, res: Response) {
  try {
    const { id } = req.params as { id: string };
    const ticket = await ticketService.getTicketById(id, getActor(req));

    // Missing or not visible to this caller: same answer either way (D-29)
    if (!ticket) {
      return res.status(404).json({ message: "Ticket not found" });
    }

    res.json(ticket);
    console.log("Ticket found by ID:", id);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Server error" });
  }
}

// Messages for each reason the service refuses an edit on a ticket the caller can see
const FORBIDDEN_MESSAGES = {
  ticket_closed: "Closed tickets can't be edited",
  status_not_allowed: "You can only change the status to closed",
} as const;

export async function updateTicket(req: AuthedRequest, res: Response) {
  try {
    const { id } = req.params as { id: string };
    const { title, description, status, priority } = req.body;

    const result = await ticketService.updateTicket(id, getActor(req), {
      title,
      description,
      status,
      priority,
    });

    if (!result.ok) {
      if (result.reason === "not_found") {
        return res.status(404).json({ message: "Ticket not found" });
      }
      return res
        .status(403)
        .json({ message: FORBIDDEN_MESSAGES[result.reason] });
    }

    res.json(result.ticket);
    console.log("Ticket updated with ID:", id);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Server error" });
  }
}

export async function closeTicket(req: AuthedRequest, res: Response) {
  try {
    const { id } = req.params as { id: string };

    const result = await ticketService.closeTicket(id, getActor(req));

    if (!result.ok) {
      if (result.reason === "not_found") {
        return res.status(404).json({ message: "Ticket not found" });
      }
      return res.status(409).json({ message: "Ticket is already closed" });
    }

    console.log("Ticket closed with ID:", id);
    res.json(result.ticket);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Server error" });
  }
}
