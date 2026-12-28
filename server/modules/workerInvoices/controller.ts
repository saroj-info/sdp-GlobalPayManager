/** Invoices a worker (contractor) sends to a business. */
import { handle } from "../../middleware/errorHandler";
import { sendResult } from "../../lib/result";
import * as service from "./service";

export const listInvoices = handle("Failed to fetch invoices", async (req, res) =>
  sendResult(res, await service.listInvoices({ actor: req.user })));

export const createInvoice = handle("Failed to create invoice", async (req, res) =>
  sendResult(res, await service.createInvoice({ actor: req.user, body: req.body })));

export const createInvoiceFromTimesheet = handle("Failed to create invoice from timesheet", async (req, res) =>
  sendResult(res, await service.createInvoiceFromTimesheet({ actor: req.user, params: req.params, body: req.body })));

export const updateInvoiceStatus = handle("Failed to update invoice status", async (req, res) =>
  sendResult(res, await service.updateInvoiceStatus({ params: req.params, body: req.body, actor: req.user })));
