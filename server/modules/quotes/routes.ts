/**
 * HTTP layer for quotes (SDP users only; the fee schedule needs an SDP admin).
 *   GET    /api/quotes/defaults?countryId&category&billingAgent&jurisdiction   (registered BEFORE /:id)
 *   GET    /api/quotes?page&pageSize&search&status&countryId&sortBy
 *   POST   /api/quotes
 *   GET    /api/quotes/:id
 *   PUT    /api/quotes/:id            full replace, totals recomputed
 *   DELETE /api/quotes/:id
 *   POST   /api/quotes/:id/duplicate
 *   POST   /api/quotes/:id/send?to&message   raw application/pdf body (the PDF built by the client)
 *   GET    /api/admin/quote-fee-defaults
 *   PUT    /api/admin/quote-fee-defaults
 * Public (no auth, rate limited, never cached) — the email's Accept / Reject links:
 *   GET    /api/quote-response/:token            what the link points at (never changes state)
 *   POST   /api/quote-response/:token            { action: 'accept' | 'reject', note? }
 *   POST   /api/quote-response/:token/feedback   { feedback } once, after an acceptance
 */
import express, { type Express, type RequestHandler } from "express";
import { logError } from "../../lib/logger";
import { sendError } from "../../lib/result";
import { apiRateLimiter } from "../../middleware/rateLimit";
import * as controller from "./controller";

const QUOTE_PDF_MAX_BYTES = 5 * 1024 * 1024;

const linkRateLimiter = apiRateLimiter(30, 60_000);

/**
 * Buffers the `application/pdf` body of the send route. `express.json()` never
 * sees these requests (its 100 KB limit does not apply). Parser errors are
 * answered here because the global handler rethrows.
 */
const rawPdfBody: RequestHandler = (req, res, next) => {
  const parser = express.raw({ type: "application/pdf", limit: QUOTE_PDF_MAX_BYTES });
  parser(req, res, (err?: any) => {
    if (!err) return next();
    if (err.type === "entity.too.large") {
      return sendError(res, 413, { message: "The quote PDF must be 5 MB or smaller", code: "QUOTE_PDF_TOO_LARGE" });
    }
    logError("[quotes] pdf body", err);
    return sendError(res, 400, { message: "Could not read the quote PDF", code: "QUOTE_PDF_INVALID" });
  });
};

export function registerQuotesRoutes(
  app: Express,
  authMiddleware: RequestHandler,
  requireSdp: RequestHandler,
  requireAdmin: RequestHandler,
): void {
  // Defaults first: Express would otherwise read "defaults" as a quote id.
  app.get("/api/quotes/defaults", authMiddleware, requireSdp, controller.getQuoteDefaults);
  app.get("/api/quotes", authMiddleware, requireSdp, controller.listQuotes);
  app.post("/api/quotes", authMiddleware, requireSdp, controller.createQuote);
  app.get("/api/quotes/:id", authMiddleware, requireSdp, controller.getQuote);
  app.put("/api/quotes/:id", authMiddleware, requireSdp, controller.updateQuote);
  app.delete("/api/quotes/:id", authMiddleware, requireSdp, controller.deleteQuote);
  app.post("/api/quotes/:id/duplicate", authMiddleware, requireSdp, controller.duplicateQuote);
  app.post("/api/quotes/:id/send", authMiddleware, requireSdp, rawPdfBody, controller.sendQuote);
  app.post("/api/quotes/:id/worker", authMiddleware, requireSdp, controller.createQuoteWorker);
  app.get("/api/quote-response/:token", linkRateLimiter, controller.getQuoteResponse);
  app.post("/api/quote-response/:token", linkRateLimiter, controller.respondToQuote);
  app.post("/api/quote-response/:token/feedback", linkRateLimiter, controller.addQuoteFeedback);
  app.get("/api/admin/quote-fee-defaults", authMiddleware, requireAdmin, controller.getFeeDefaults);
  app.put("/api/admin/quote-fee-defaults", authMiddleware, requireAdmin, controller.saveFeeDefaults);
}
