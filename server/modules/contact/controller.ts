/** Public contact form. */
import { handle } from "../../middleware/errorHandler";
import { sendResult } from "../../lib/result";
import * as service from "./service";

export const submitContactForm = handle("Failed to process contact form submission", async (req, res) =>
  sendResult(res, await service.submitContactForm({ body: req.body })));
