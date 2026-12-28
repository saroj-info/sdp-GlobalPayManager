/** Invoices from a business to its host clients. */
import { handle } from "../../middleware/errorHandler";
import { sendResult } from "../../lib/result";
import * as service from "./service";

export const listClientInvoices = handle("Failed to fetch client invoices", async (req, res) =>
  sendResult(res, await service.listClientInvoices({ actor: req.user })));

export const createClientInvoice = handle("Failed to create client invoice", async (req, res) =>
  sendResult(res, await service.createClientInvoice({ actor: req.user, body: req.body })));
