/** Timesheets: list, create, edit, submit and delete. */
import { handle } from "../../middleware/errorHandler";
import { sendResult } from "../../lib/result";
import * as service from "./service";

export const listAllTimesheets = handle("Failed to fetch timesheets", async (req, res) =>
  sendResult(res, await service.listAllTimesheets({ actor: req.user })));

export const createTimesheet = handle("Failed to create timesheet", async (req, res) =>
  sendResult(res, await service.createTimesheet({ actor: req.user, body: req.body })));

export const submitTimesheet = handle("Failed to submit timesheet", async (req, res) =>
  sendResult(res, await service.submitTimesheet({ params: req.params, actor: req.user })));

export const updateTimesheet = handle("Failed to update timesheet", async (req, res) =>
  sendResult(res, await service.updateTimesheet({ params: req.params, actor: req.user, body: req.body })));

export const deleteTimesheet = handle("Failed to delete timesheet", async (req, res) =>
  sendResult(res, await service.deleteTimesheet({ params: req.params, actor: req.user })));
