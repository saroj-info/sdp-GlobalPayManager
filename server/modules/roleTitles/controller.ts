/** Role titles. */
import type { Response } from "express";
import { sendResult } from "../../lib/result";
import * as service from "./service";

export async function listRoleTitles(req: any, res: Response) {
  try {
    return sendResult(res, await service.listRoleTitles({ actor: req.user }));
  } catch (error: any) {
    console.error("Error fetching role titles:", error);
    res.status(500).json({ message: "Failed to fetch role titles" });
  }
}

export async function createRoleTitle(req: any, res: Response) {
  try {
    return sendResult(res, await service.createRoleTitle({ actor: req.user, body: req.body }));
  } catch (error: any) {
    console.error("Error creating role title:", error);
    res.status(400).json({ message: "Failed to create role title" });
  }
}
