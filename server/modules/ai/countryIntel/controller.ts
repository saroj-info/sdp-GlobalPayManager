/** Request handlers; the URLs and access checks are in routes.ts. */
import { sendError, sendFailure } from "../../../lib/result";
import { handle } from "../../../middleware/errorHandler";
import { isAiCountryIntelEnabled } from "../openaiClient";
import { aiUser, logPrompt } from "../request";
import { runCountryIntel } from "./service";
import { resolveSearchScope } from "../search/authorize";
import { archiveSession, getSessionWithMessages, listSessionsForUser } from "../search/sessions";
import type { CountryIntelRequest } from "./types";

const FEATURE = "country-intel";

export const askCountryIntel = handle("Country intel failed", async (req, res) => {
  if (!isAiCountryIntelEnabled()) {
    return sendError(res, 404, { message: "Not found", code: "AI_DISABLED" });
  }
  const user = aiUser(req);
  if (!user.id) return sendError(res, 401, { message: "Unauthorized" });

  const body: CountryIntelRequest = {
    query: typeof req.body?.query === "string" ? req.body.query : "",
    sessionId: typeof req.body?.sessionId === "string" ? req.body.sessionId : undefined,
    country: typeof req.body?.country === "string" ? req.body.country : "",
    jurisdiction: typeof req.body?.jurisdiction === "string" ? req.body.jurisdiction : undefined,
    employmentType:
      typeof req.body?.employmentType === "string" ? req.body.employmentType : undefined,
  };

  const result = await runCountryIntel(user, body);
  if (result.audit) {
    void logPrompt({ userId: user.id, endpoint: FEATURE, businessId: result.audit.businessId, prompt: body.query, audit: result.audit });
  }
  if (!result.ok) {
    return sendFailure(res, result);
  }
  return res.json(result.data);
}, { code: "AI_INTERNAL_ERROR" });

// ------------------------------------------------------------------
// Session routes. Ownership-guarded on req.user.id AND feature-guarded
// so country-intel can never read or archive an AI-search session (and
// vice versa). Uniform 404s avoid leaking session existence.
// ------------------------------------------------------------------
export const listSessions = handle("Failed to load sessions", async (req, res) => {
  if (!isAiCountryIntelEnabled()) {
    return sendError(res, 404, { message: "Not found", code: "AI_DISABLED" });
  }
  const user = aiUser(req);
  if (!user.id) return sendError(res, 401, { message: "Unauthorized" });
  const scope = await resolveSearchScope(user);
  if (scope.kind === "denied") {
    return sendError(res, scope.status, { message: scope.message, code: "FORBIDDEN" });
  }
  const items = await listSessionsForUser(user.id, {
    role: scope.role,
    feature: FEATURE,
  });
  return res.json({ items });
});

export const getSession = handle("Failed to load the session", async (req, res) => {
  if (!isAiCountryIntelEnabled()) {
    return sendError(res, 404, { message: "Not found", code: "AI_DISABLED" });
  }
  const user = aiUser(req);
  if (!user.id) return sendError(res, 401, { message: "Unauthorized" });
  const id = String(req.params.id || "").trim();
  if (!id) return sendError(res, 404, { message: "Session not found", code: "SESSION_NOT_FOUND" });
  const data = await getSessionWithMessages(id, user.id, FEATURE);
  if (!data) return sendError(res, 404, { message: "Session not found", code: "SESSION_NOT_FOUND" });
  return res.json(data);
});

export const deleteSession = handle("Failed to delete the session", async (req, res) => {
  if (!isAiCountryIntelEnabled()) {
    return sendError(res, 404, { message: "Not found", code: "AI_DISABLED" });
  }
  const user = aiUser(req);
  if (!user.id) return sendError(res, 401, { message: "Unauthorized" });
  const id = String(req.params.id || "").trim();
  if (!id) return sendError(res, 404, { message: "Session not found", code: "SESSION_NOT_FOUND" });
  const ok = await archiveSession(id, user.id, FEATURE);
  if (!ok) return sendError(res, 404, { message: "Session not found", code: "SESSION_NOT_FOUND" });
  return res.json({ id, archived: true });
});
