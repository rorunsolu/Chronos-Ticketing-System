import express from "express";
import { getAssignableUsers } from "../controllers/userController.js";
import { requireAuth } from "../middleware/authMw.js";

const router = express.Router();

router.get("/assignable", requireAuth, getAssignableUsers);

export default router;
