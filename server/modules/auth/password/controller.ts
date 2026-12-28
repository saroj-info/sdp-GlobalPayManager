/** Password reset and change. */
import { handle } from "../../../middleware/errorHandler";
import { sendResult } from "../../../lib/result";
import * as service from "./service";

export const requestPasswordReset = handle("Unable to process request. Please try again.", async (req, res) =>
  sendResult(res, await service.requestPasswordReset({ body: req.body })));

export const resetPassword = handle("Unable to reset password. Please try again.", async (req, res) =>
  sendResult(res, await service.resetPassword({ body: req.body })));

export const changePassword = handle("Failed to update password", async (req, res) =>
  sendResult(res, await service.changePassword({ actor: req.user, body: req.body })));
