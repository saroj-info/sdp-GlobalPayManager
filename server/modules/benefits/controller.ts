/** Benefits package (sample data). */
import { handle } from "../../middleware/errorHandler";
import { sendResult } from "../../lib/result";
import * as service from "./service";

export const getBenefitsPackage = handle("Failed to fetch benefits package", async (req, res) =>
  sendResult(res, await service.getBenefitsPackage({ actor: req.user })));
