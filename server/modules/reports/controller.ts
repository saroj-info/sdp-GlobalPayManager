/** Reports for SDP staff. */
import { handle } from "../../middleware/errorHandler";
import { sendResult } from "../../lib/result";
import * as service from "./service";

export const getSdpInvoiceReport = handle("Failed to generate SDP invoice report", async (req, res) =>
  sendResult(res, await service.getSdpInvoiceReport({ query: req.query, actor: req.user })));

export const getTimesheetReport = handle("Failed to generate timesheet report", async (req, res) =>
  sendResult(res, await service.getTimesheetReport({ query: req.query, actor: req.user })));

export const getPayslipReport = handle("Failed to generate payslip report", async (req, res) =>
  sendResult(res, await service.getPayslipReport({ query: req.query, actor: req.user })));

export const emailReport = handle("Failed to send report via email", async (req, res) =>
  sendResult(res, await service.emailReport({ body: req.body, actor: req.user })));
