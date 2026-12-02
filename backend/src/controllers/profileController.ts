import { supabasePool } from "../db.js";
import { Response } from "express";
import { AuthedRequest } from "../middleware/authMw.js";

export async function getProfile(req: AuthedRequest, res: Response) {
  try {
    const userId = req.user?.sub;

    const result = await supabasePool.query(
      `
      SELECT *
      FROM users
      WHERE id = $1
      `,
      [userId],
    );

    res.json(result.rows[0]);
  } catch (error) {
    res.status(500).json({
      message: "Server error",
    });
  }
}

export async function updateProfile(req: AuthedRequest, res: Response) {
  try {
    const userId = req.user?.sub;

    // Only the name is editable here. perm_level is deliberately not read from the
    // body, so users can't change their own permission level (D-06).
    const name = typeof req.body?.name === "string" ? req.body.name.trim() : "";

    if (!name) {
      return res.status(400).json({ message: "Name is required" });
    }

    const result = await supabasePool.query(
      `
      UPDATE public.users
      SET
        name = $1,
        updated_at = NOW()
      WHERE id = $2
      RETURNING *
      `,
      [name, userId],
    );

    res.json(result.rows[0]);
  } catch (error) {
    res.status(500).json({
      message: "There was an error updating your profile",
    });
  }
}
