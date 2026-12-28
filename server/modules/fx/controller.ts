/** Request handlers; the URLs and access checks are in routes.ts. */
import { sendFailure } from "../../lib/result";
import { handle } from "../../middleware/errorHandler";
import { fxService } from "./service";

export const getRates = handle("Failed to load exchange rates", async (_req, res) => {
  res.setHeader("Cache-Control", "no-store");
  const result = await fxService.getUsdRates();
  if (!result.ok) return sendFailure(res, result);
  return res.json(result.data);
});
