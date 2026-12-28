/** Payslips and their files. */
import { handle } from "../../middleware/errorHandler";
import { sendResult } from "../../lib/result";
import * as service from "./service";

export const listPayslips = handle("Failed to fetch payslips", async (req, res) =>
  sendResult(res, await service.listPayslips({ actor: req.user })));

export const listPayslipsByBusiness = handle("Failed to fetch business payslips", async (req, res) =>
  sendResult(res, await service.listPayslipsByBusiness({ params: req.params, actor: req.user })));

export const listPayslipsByWorker = handle("Failed to fetch worker payslips", async (req, res) =>
  sendResult(res, await service.listPayslipsByWorker({ params: req.params, actor: req.user })));

export const getPayslipDownloadUrl = handle("Failed to generate download URL", async (req, res) =>
  sendResult(res, await service.getPayslipDownloadUrl({ actor: req.user, params: req.params })), { messages: { OBJECT_NOT_FOUND: "The document is not available. Upload it again." } });

export const createPayslip = handle("Failed to create payslip", async (req, res) =>
  sendResult(res, await service.createPayslip({ actor: req.user, body: req.body })));

export const updatePayslip = handle("Failed to update payslip", async (req, res) =>
  sendResult(res, await service.updatePayslip({ actor: req.user, params: req.params, body: req.body })));

export const deletePayslip = handle("Failed to delete payslip", async (req, res) =>
  sendResult(res, await service.deletePayslip({ actor: req.user, params: req.params })));

export const claimPayslipDocument = handle("Failed to store the payslip file", async (req, res) =>
  sendResult(res, await service.claimPayslipDocument({ actor: req.user, body: req.body })));
