import express from "express";
import {
  getTickets,
  createTicket,
  getTicketById,
  updateTicket,
  closeTicket,
  assignTicket,
} from "../controllers/ticketController.js";
import { requireAuth } from "../middleware/authMw.js";

const router = express.Router();

router.get("/", requireAuth, getTickets);
router.post("/", requireAuth, createTicket);
router.get("/:id", requireAuth, getTicketById);
router.patch("/:id", requireAuth, updateTicket);
router.post("/:id/close", requireAuth, closeTicket);
router.post("/:id/assign", requireAuth, assignTicket);

export default router;
