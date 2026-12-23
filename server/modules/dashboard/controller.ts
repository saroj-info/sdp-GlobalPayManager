/** Request handlers; the URLs and access checks are in routes.ts. */
import type { Response } from "express";
import { getDashboardSummary } from "./service";

export async function getSummary(req: any, res: Response) {
  try {
    const userId = req.user?.id;
    if (!userId) return res.status(401).json({ message: "Unauthorized" });

    const result = await getDashboardSummary({
      id: userId,
      userType: req.user?.userType,
      activeRole: req.user?.activeRole,
      availableRoles: req.user?.availableRoles,
      sdpRole: req.user?.sdpRole ?? null,
      accessibleBusinessIds: req.user?.accessibleBusinessIds ?? [],
    });
    if (!result.ok) return res.status(result.status).json({ message: result.message });
    return res.json(result.data);
  } catch (error: any) {
    console.error("[dashboard] Error building summary:", error?.message ?? String(error));
    return res.status(500).json({ message: "Failed to load dashboard summary" });
  }
}
