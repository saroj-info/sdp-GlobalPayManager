/** SDP invoices: list, create, edit and status. */
import { handle } from "../../middleware/errorHandler";
import { sendResult } from "../../lib/result";
import * as service from "./service";

export const listSdpInvoices = handle("Failed to fetch SDP invoices", async (req, res) =>
  sendResult(res, await service.listSdpInvoices({ query: req.query, actor: req.user })));

export const listInvoicesForBusiness = handle("Failed to fetch SDP invoices", async (req, res) =>
  sendResult(res, await service.listInvoicesForBusiness({ actor: req.user })));

export const createSdpInvoice = handle("Failed to create SDP invoice", async (req, res) =>
  sendResult(res, await service.createSdpInvoice({ actor: req.user, body: req.body })));

export const createSdpInvoiceFromTimesheet = handle("Failed to create SDP invoice from timesheet", async (req, res) =>
  sendResult(res, await service.createSdpInvoiceFromTimesheet({ actor: req.user, params: req.params, body: req.body })));

export const createConsolidatedInvoice = handle("Failed to create consolidated invoice", async (req, res) =>
  sendResult(res, await service.createConsolidatedInvoice({ actor: req.user, body: req.body })));

export const listInvoiceTimesheets = handle("Failed to fetch invoice timesheets", async (req, res) =>
  sendResult(res, await service.listInvoiceTimesheets({ params: req.params })));

export const retractInvoice = handle("Failed to retract invoice", async (req, res) =>
  sendResult(res, await service.retractInvoice({ params: req.params })));

export const deleteSdpInvoice = handle("Failed to delete invoice", async (req, res) =>
  sendResult(res, await service.deleteSdpInvoice({ params: req.params })));

export const updateInvoiceStatus = handle("Failed to update SDP invoice status", async (req, res) =>
  sendResult(res, await service.updateInvoiceStatus({ params: req.params, body: req.body })));

export const getSdpInvoice = handle("Failed to fetch SDP invoice", async (req, res) =>
  sendResult(res, await service.getSdpInvoice({ params: req.params })));

export const updateSdpInvoice = handle("Failed to update SDP invoice", async (req, res) =>
  sendResult(res, await service.updateSdpInvoice({ params: req.params, body: req.body, actor: req.user })));

export const reviseInvoice = handle("Failed to revise SDP invoice", async (req, res) =>
  sendResult(res, await service.reviseInvoice({ params: req.params })));
