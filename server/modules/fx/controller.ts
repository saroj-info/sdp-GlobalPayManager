/** Request handlers; the URLs and access checks are in routes.ts. */
import type { Request, Response } from "express";
import { fxService } from "./service";

export async function getRates(_req: Request, res: Response) {
  res.setHeader("Cache-Control", "no-store");
  try {
    const result = await fxService.getUsdRates();
    if (!result.ok) return res.status(result.status).json({ message: result.message, code: result.code });
    return res.json(result.data);
  } catch (error: any) {
    console.error("[fx] rates failed:", error?.message ?? String(error));
    return res.status(500).json({ message: "Failed to load exchange rates" });
  }
}
