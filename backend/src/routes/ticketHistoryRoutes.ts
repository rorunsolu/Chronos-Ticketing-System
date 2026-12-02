import express from "express";
import { requireAuth } from "../middleware/authMw.js";
import { getTicketHistory } from "../controllers/ticketHistoryController.js";

const router = express.Router();

router.get("/:ticketId/history", requireAuth, getTicketHistory);

export default router;
