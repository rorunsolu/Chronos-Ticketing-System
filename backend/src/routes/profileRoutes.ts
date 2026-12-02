import express from "express";
import { getProfile, updateProfile } from "../controllers/profileController.js";
import { requireAuth } from "../middleware/authMw.js";

const router = express.Router();

router.get("/", requireAuth, getProfile);
router.patch("/", requireAuth, updateProfile);

export default router;
