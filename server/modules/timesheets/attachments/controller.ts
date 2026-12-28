/** Files attached to a timesheet. */
import { handle } from "../../../middleware/errorHandler";
import { sendResult } from "../../../lib/result";
import * as service from "./service";

export const addAttachment = handle("Failed to create timesheet attachment", async (req, res) =>
  sendResult(res, await service.addAttachment({ params: req.params, actor: req.user, body: req.body })));

export const listAttachments = handle("Failed to fetch timesheet attachments", async (req, res) =>
  sendResult(res, await service.listAttachments({ params: req.params, actor: req.user })));

export const deleteAttachment = handle("Failed to delete timesheet attachment", async (req, res) =>
  sendResult(res, await service.deleteAttachment({ params: req.params, actor: req.user })));
