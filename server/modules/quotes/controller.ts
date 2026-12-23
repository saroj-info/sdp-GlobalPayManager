/** Request handlers; the URLs and access checks are in routes.ts. */
import type { Response } from "express";
import { getEmailBaseUrl } from "../../emailService";
import { QUOTE_STATUSES, sendQuoteSchema, type QuoteStatus } from "@shared/quotes";
import { quotesService as service } from "./service";
import { ensureQuoteWorker } from "./quoteWorker";
import type { QuoteListQuery, QuoteSortBy, Result } from "./types";

function sendError(res: any, r: Extract<Result<unknown>, { ok: false }>) {
  return res.status(r.status).json({ message: r.message, ...(r.code ? { code: r.code } : {}), ...(r.extra ?? {}) });
}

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

export async function getQuoteDefaults(req: any, res: Response) {
  res.setHeader("Cache-Control", "no-store");
  try {
    const countryId = str(req.query.countryId, 10);
    const category = str(req.query.category, 40);
    if (!countryId || !category) return res.status(400).json({ message: "countryId and category are required", code: "QUOTE_INVALID" });
    const result = await service.getDefaults({
      countryId,
      category,
      billingAgent: String(req.query.billingAgent ?? "") === "true",
      jurisdiction: str(req.query.jurisdiction) ?? null,
    });
    if (!result.ok) return sendError(res, result);
    return res.json(result.data);
  } catch (error: any) {
    console.error("[quotes] defaults failed:", error?.message ?? String(error));
    return res.status(500).json({ message: "Failed to load quote defaults" });
  }
}

export async function listQuotes(req: any, res: Response) {
  try {
    const result = await service.list(parseListQuery(req.query ?? {}));
    if (!result.ok) return sendError(res, result);
    return res.json(result.data);
  } catch (error: any) {
    console.error("[quotes] list failed:", error?.message ?? String(error));
    return res.status(500).json({ message: "Failed to load quotes" });
  }
}

export async function createQuote(req: any, res: Response) {
  try {
    const result = await service.create(authUser(req), req.body);
    if (!result.ok) return sendError(res, result);
    return res.status(201).json({ quote: result.data });
  } catch (error: any) {
    console.error("[quotes] create failed:", error?.message ?? String(error));
    return res.status(500).json({ message: "Failed to save the quote" });
  }
}

export async function getQuote(req: any, res: Response) {
  try {
    const result = await service.get(String(req.params.id));
    if (!result.ok) return sendError(res, result);
    return res.json({ quote: result.data });
  } catch (error: any) {
    console.error("[quotes] get failed:", error?.message ?? String(error));
    return res.status(500).json({ message: "Failed to load the quote" });
  }
}

export async function updateQuote(req: any, res: Response) {
  try {
    const result = await service.update(authUser(req), String(req.params.id), req.body);
    if (!result.ok) return sendError(res, result);
    return res.json({ quote: result.data });
  } catch (error: any) {
    console.error("[quotes] update failed:", error?.message ?? String(error));
    return res.status(500).json({ message: "Failed to save the quote" });
  }
}

export async function deleteQuote(req: any, res: Response) {
  try {
    const result = await service.remove(String(req.params.id));
    if (!result.ok) return sendError(res, result);
    return res.status(204).end();
  } catch (error: any) {
    console.error("[quotes] delete failed:", error?.message ?? String(error));
    return res.status(500).json({ message: "Failed to delete the quote" });
  }
}

export async function duplicateQuote(req: any, res: Response) {
  try {
    const result = await service.duplicate(authUser(req), String(req.params.id));
    if (!result.ok) return sendError(res, result);
    return res.status(201).json({ quote: result.data });
  } catch (error: any) {
    console.error("[quotes] duplicate failed:", error?.message ?? String(error));
    return res.status(500).json({ message: "Failed to duplicate the quote" });
  }
}

export async function sendQuote(req: any, res: Response) {
  try {
    const parsed = sendQuoteSchema.safeParse({ to: req.query.to, message: req.query.message ?? "" });
    if (!parsed.success) {
      return res.status(400).json({ message: parsed.error.issues[0]?.message ?? "Enter a valid email address", code: "QUOTE_INVALID" });
    }
    if (!Buffer.isBuffer(req.body) || req.body.length === 0) {
      return res.status(400).json({ message: "The quote PDF is missing from the request", code: "QUOTE_PDF_REQUIRED" });
    }
    const result = await service.send(authUser(req), String(req.params.id), { ...parsed.data, pdf: req.body, baseUrl: getEmailBaseUrl() });
    if (!result.ok) return sendError(res, result);
    return res.json({ quote: result.data });
  } catch (error: any) {
    console.error("[quotes] send failed:", error?.message ?? String(error));
    return res.status(500).json({ message: "Failed to send the quote" });
  }
}

// ── Convert: the quote's employee as a worker (called by the contract wizard) ──
export async function createQuoteWorker(req: any, res: Response) {
  try {
    const result = await ensureQuoteWorker(
      { ...authUser(req), accessibleBusinessIds: req.user?.accessibleBusinessIds ?? [] },
      String(req.params.id),
      req.body,
    );
    if (!result.ok) return sendError(res, result);
    return res.status(result.data.created ? 201 : 200).json(result.data);
  } catch (error: any) {
    console.error("[quotes] quote worker failed:", error?.message ?? String(error));
    return res.status(500).json({ message: "Failed to create the worker from the quote" });
  }
}

// ── Email link: look up (public, read-only) ──────────────────────────────
export async function getQuoteResponse(req: any, res: Response) {
  res.setHeader("Cache-Control", "no-store");
  try {
    const result = await service.getResponsePage(String(req.params.token || ""));
    if (!result.ok) return sendError(res, result);
    return res.json(result.data);
  } catch (error: any) {
    console.error("[quotes] response link lookup failed:", error?.message ?? String(error));
    return res.status(500).json({ message: "Could not load this quote link" });
  }
}

// ── Email link: the client's answer (public, the confirm click) ──────────
export async function respondToQuote(req: any, res: Response) {
  res.setHeader("Cache-Control", "no-store");
  try {
    const result = await service.respond(String(req.params.token || ""), req.body, getEmailBaseUrl());
    if (!result.ok) return sendError(res, result);
    return res.json({
      message: result.data.action === "accepted" ? "Quote accepted." : "Quote declined.",
      ...result.data,
    });
  } catch (error: any) {
    console.error("[quotes] response link decision failed:", error?.message ?? String(error));
    return res.status(500).json({ message: "Could not record your answer. Please try again." });
  }
}

export async function addQuoteFeedback(req: any, res: Response) {
  res.setHeader("Cache-Control", "no-store");
  try {
    const result = await service.addFeedback(String(req.params.token || ""), req.body, getEmailBaseUrl());
    if (!result.ok) return sendError(res, result);
    return res.json({ message: "Thank you for your feedback.", ...result.data });
  } catch (error: any) {
    console.error("[quotes] response feedback failed:", error?.message ?? String(error));
    return res.status(500).json({ message: "Could not save your feedback. Please try again." });
  }
}

export async function getFeeDefaults(_req: any, res: Response) {
  try {
    const result = await service.getFeeDefaults();
    if (!result.ok) return sendError(res, result);
    return res.json({ items: result.data });
  } catch (error: any) {
    console.error("[quotes] fee defaults read failed:", error?.message ?? String(error));
    return res.status(500).json({ message: "Failed to load SDP fee defaults" });
  }
}

export async function saveFeeDefaults(req: any, res: Response) {
  try {
    const result = await service.saveFeeDefaults(authUser(req), req.body);
    if (!result.ok) return sendError(res, result);
    return res.json({ items: result.data });
  } catch (error: any) {
    console.error("[quotes] fee defaults save failed:", error?.message ?? String(error));
    return res.status(500).json({ message: "Failed to save SDP fee defaults" });
  }
}
