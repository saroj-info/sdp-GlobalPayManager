/** Request handlers; the URLs and access checks are in routes.ts. */
import { sendFailure } from "../../../lib/result";
import { handle } from "../../../middleware/errorHandler";
import { getSettings, updateSettings, getUsageToday } from "./service";

export const getAiSettings = handle("Failed to load AI settings", async (_req, res) =>
  res.json(await getSettings()));

export const updateAiSettings = handle("Failed to save AI settings", async (req, res) => {
  const result = await updateSettings(req.body?.dailyTokenLimit, req.user?.id);
  if (!result.ok) return sendFailure(res, result);
  return res.json(result.data);
});

export const getUsage = handle("Failed to load AI usage", async (_req, res) =>
  res.json({ items: await getUsageToday() }));
