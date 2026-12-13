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

// Checked before querying: Postgres throws on a malformed uuid, which would be a 500
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Body `{ assigneeId: string | null }`; null unassigns (D-31)
export async function assignTicket(req: AuthedRequest, res: Response) {
  try {
    const { id } = req.params as { id: string };
    const assigneeId = req.body?.assigneeId;

    if (
      assigneeId !== null &&
      (typeof assigneeId !== "string" || !UUID_PATTERN.test(assigneeId))
    ) {
      return res
        .status(400)
        .json({ message: "assigneeId must be a user ID or null" });
    }
    // A malformed ticket ID can't match any ticket
    if (!UUID_PATTERN.test(id)) {
      return res.status(404).json({ message: "Ticket not found" });
    }

    const result = await ticketService.assignTicket(
      id,
      getActor(req),
      assigneeId,
    );

    if (!result.ok) {
      switch (result.reason) {
        case "not_found":
          return res.status(404).json({ message: "Ticket not found" });
        case "forbidden":
          return res
            .status(403)
            .json({ message: "Only agents and admins can assign tickets" });
        case "invalid_assignee":
          return res
            .status(400)
            .json({ message: "Tickets can only be assigned to agents or admins" });
      }
    }

    console.log("Ticket assigned with ID:", id);
    res.json(result.ticket);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Server error" });
  }
}
