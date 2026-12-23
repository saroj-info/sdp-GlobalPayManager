/** Benefits package (sample data). */
import type { Response } from "express";
import { sendResult } from "../../lib/result";
import * as service from "./service";

export async function getBenefitsPackage(req: any, res: Response) {
  try {
    return sendResult(res, await service.getBenefitsPackage({ actor: req.user }));
  } catch (error: any) {
    console.error("Error fetching benefits package:", error);
    res.status(500).json({ message: "Failed to fetch benefits package" });
  }
}
