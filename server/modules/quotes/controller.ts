/** Request handlers; the URLs and access checks are in routes.ts. */
import { sendError, sendFailure } from "../../lib/result";
import { handle } from "../../middleware/errorHandler";
import { getEmailBaseUrl } from "../../emailService";
import { QUOTE_STATUSES, sendQuoteSchema, type QuoteStatus } from "@shared/quotes";
import { quotesService as service } from "./service";
import { ensureQuoteWorker } from "./quoteWorker";
import type { QuoteListQuery, QuoteSortBy } from "./types";

function str(v: unknown, max = 120): string | undefined {
  return typeof v === "string" && v.trim() ? v.trim().slice(0, max) : undefined;
}

export function parseListQuery(q: Record<string, unknown>): QuoteListQuery {
  const page = Math.max(1, parseInt(String(q.page ?? "1"), 10) || 1);
  const pageSize = Math.min(100, Math.max(1, parseInt(String(q.pageSize ?? "20"), 10) || 20));
  const status = str(q.status);
  const sortBy = str(q.sortBy);
  return {
    page,
    pageSize,
    search: str(q.search, 100),
    status: status && (QUOTE_STATUSES as readonly string[]).includes(status) ? (status as QuoteStatus) : undefined,
    countryId: str(q.countryId, 10),
    sortBy: sortBy && ["updated", "number", "country"].includes(sortBy) ? (sortBy as QuoteSortBy) : "updated",
  };
}

function authUser(req: any) {
  return { id: String(req.user?.id), userType: String(req.user?.userType ?? ""), sdpRole: req.user?.sdpRole ?? null };
}

export const getQuoteDefaults = handle("Failed to load quote defaults", async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  const countryId = str(req.query.countryId, 10);
  const category = str(req.query.category, 40);
  if (!countryId || !category) return sendError(res, 400, { message: "countryId and category are required", code: "QUOTE_INVALID" });
  const result = await service.getDefaults({
    countryId,
    category,
    billingAgent: String(req.query.billingAgent ?? "") === "true",
    jurisdiction: str(req.query.jurisdiction) ?? null,
  });
  if (!result.ok) return sendFailure(res, result);
  return res.json(result.data);
});

export const listQuotes = handle("Failed to load quotes", async (req, res) => {
  const result = await service.list(parseListQuery(req.query ?? {}));
  if (!result.ok) return sendFailure(res, result);
  return res.json(result.data);
});

export const createQuote = handle("Failed to save the quote", async (req, res) => {
  const result = await service.create(authUser(req), req.body);
  if (!result.ok) return sendFailure(res, result);
  return res.status(201).json({ quote: result.data });
});

export const getQuote = handle("Failed to load the quote", async (req, res) => {
  const result = await service.get(String(req.params.id));
  if (!result.ok) return sendFailure(res, result);
  return res.json({ quote: result.data });
});

export const updateQuote = handle("Failed to save the quote", async (req, res) => {
  const result = await service.update(authUser(req), String(req.params.id), req.body);
  if (!result.ok) return sendFailure(res, result);
  return res.json({ quote: result.data });
});

export const deleteQuote = handle("Failed to delete the quote", async (req, res) => {
  const result = await service.remove(String(req.params.id));
  if (!result.ok) return sendFailure(res, result);
  return res.status(204).end();
});

export const duplicateQuote = handle("Failed to duplicate the quote", async (req, res) => {
  const result = await service.duplicate(authUser(req), String(req.params.id));
  if (!result.ok) return sendFailure(res, result);
  return res.status(201).json({ quote: result.data });
});

export const sendQuote = handle("Failed to send the quote", async (req, res) => {
  const parsed = sendQuoteSchema.safeParse({ to: req.query.to, message: req.query.message ?? "" });
  if (!parsed.success) {
    return sendError(res, 400, { message: parsed.error.issues[0]?.message ?? "Enter a valid email address", code: "QUOTE_INVALID" });
  }
  if (!Buffer.isBuffer(req.body) || req.body.length === 0) {
    return sendError(res, 400, { message: "The quote PDF is missing from the request", code: "QUOTE_PDF_REQUIRED" });
  }
  const result = await service.send(authUser(req), String(req.params.id), { ...parsed.data, pdf: req.body, baseUrl: getEmailBaseUrl() });
  if (!result.ok) return sendFailure(res, result);
  return res.json({ quote: result.data });
});

// ── Convert: the quote's employee as a worker (called by the contract wizard) ──
export const createQuoteWorker = handle("Failed to create the worker from the quote", async (req, res) => {
  const result = await ensureQuoteWorker(
    { ...authUser(req), accessibleBusinessIds: req.user?.accessibleBusinessIds ?? [] },
    String(req.params.id),
    req.body,
  );
  if (!result.ok) return sendFailure(res, result);
  return res.status(result.data.created ? 201 : 200).json(result.data);
});

// ── Email link: look up (public, read-only) ──────────────────────────────
export const getQuoteResponse = handle("Could not load this quote link", async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  const result = await service.getResponsePage(String(req.params.token || ""));
  if (!result.ok) return sendFailure(res, result);
  return res.json(result.data);
});

// ── Email link: the client's answer (public, the confirm click) ──────────
export const respondToQuote = handle("Could not record your answer. Please try again.", async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  const result = await service.respond(String(req.params.token || ""), req.body, getEmailBaseUrl());
  if (!result.ok) return sendFailure(res, result);
  return res.json({
    message: result.data.action === "accepted" ? "Quote accepted." : "Quote declined.",
    ...result.data,
  });
});

export const addQuoteFeedback = handle("Could not save your feedback. Please try again.", async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  const result = await service.addFeedback(String(req.params.token || ""), req.body, getEmailBaseUrl());
  if (!result.ok) return sendFailure(res, result);
  return res.json({ message: "Thank you for your feedback.", ...result.data });
});

export const getFeeDefaults = handle("Failed to load SDP fee defaults", async (_req, res) => {
  const result = await service.getFeeDefaults();
  if (!result.ok) return sendFailure(res, result);
  return res.json({ items: result.data });
});

export const saveFeeDefaults = handle("Failed to save SDP fee defaults", async (req, res) => {
  const result = await service.saveFeeDefaults(authUser(req), req.body);
  if (!result.ok) return sendFailure(res, result);
  return res.json({ items: result.data });
});
