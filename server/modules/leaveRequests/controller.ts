/** Leave requests. */
import { handle } from "../../middleware/errorHandler";
import { sendResult } from "../../lib/result";
import * as service from "./service";

export const listLeaveRequests = handle("Failed to fetch leave requests", async (req, res) =>
  sendResult(res, await service.listLeaveRequests({ actor: req.user })));

export const createLeaveRequest = handle("Failed to create leave request", async (req, res) =>
  sendResult(res, await service.createLeaveRequest({ actor: req.user, body: req.body })));

export const decideLeaveRequest = handle("Failed to update leave request status", async (req, res) =>
  sendResult(res, await service.decideLeaveRequest({ params: req.params, body: req.body, actor: req.user })));

export const updateLeaveRequest = handle("Failed to edit leave request", async (req, res) =>
  sendResult(res, await service.updateLeaveRequest({ params: req.params, actor: req.user, body: req.body })));
