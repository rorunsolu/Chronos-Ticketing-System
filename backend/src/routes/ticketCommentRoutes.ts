import express from "express";
import {
  createComment,
  getTicketComments,
} from "../controllers/ticketCommentController.js";
import { requireAuth } from "../middleware/authMw.js";

const router = express.Router();

router.post("/:ticketId/comments", requireAuth, createComment);
router.get("/:ticketId/comments", requireAuth, getTicketComments);

export default router;
