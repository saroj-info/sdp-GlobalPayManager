/** Request handlers; the URLs and access checks are in routes.ts. */
import type { Request, Response } from "express";
import { getSettings, updateSettings, getUsageToday } from "./service";

export async function getAiSettings(_req: Request, res: Response) {
  try {
    return res.json(await getSettings());
  } catch (error: any) {
    console.error("[ai/admin-settings] read failed:", error?.message);
    return res.status(500).json({ message: "Failed to load AI settings" });
  }
}

export async function updateAiSettings(req: any, res: Response) {
  try {
    const result = await updateSettings(req.body?.dailyTokenLimit, req.user?.id);
    if (!result.ok) return res.status(result.status).json({ message: result.message });
    return res.json(result.data);
  } catch (error: any) {
    console.error("[ai/admin-settings] update failed:", error?.message);
    return res.status(500).json({ message: "Failed to save AI settings" });
  }
}

export async function getUsage(_req: Request, res: Response) {
  try {
    return res.json({ items: await getUsageToday() });
  } catch (error: any) {
    console.error("[ai/admin-settings] usage read failed:", error?.message);
    return res.status(500).json({ message: "Failed to load AI usage" });
  }
}
