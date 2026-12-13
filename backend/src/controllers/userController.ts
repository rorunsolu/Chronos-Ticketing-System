import { Response } from "express";
import { AuthedRequest, getActor } from "../middleware/authMw.js";
import { isStaff } from "../services/ticketAccess.js";
import * as userService from "../services/userService.js";

// Staff only: the list exists for the assignee picker (D-31)
export async function getAssignableUsers(req: AuthedRequest, res: Response) {
  try {
    if (!isStaff(getActor(req))) {
      return res
        .status(403)
        .json({ message: "Only agents and admins can assign tickets" });
    }

    res.json(await userService.getAssignableUsers());
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Server error" });
  }
}
