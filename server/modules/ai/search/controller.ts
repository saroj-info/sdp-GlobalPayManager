/** Request handlers; the URLs and access checks are in routes.ts. */
import { sendError, sendFailure } from "../../../lib/result";
import { handle } from "../../../middleware/errorHandler";
import { isAiSearchEnabled } from "../openaiClient";
import { aiUser, logPrompt } from "../request";
import { runSearch } from "./service";
import { getPrimer, listPrimersForRole } from "./primerRegistry";
import { resolveSearchScope } from "./authorize";
import { archiveSession, createSession, getSessionWithMessages, listSessionsForUser, renameSession } from "./sessions";
import type { AuthUser, ChatMessage, SearchRequest } from "./types";

export const search = handle("Search failed", async (req, res) => {
  if (!isAiSearchEnabled()) {
    return sendError(res, 404, { message: "Not found", code: "AI_DISABLED" });
  }

  const user: AuthUser = aiUser(req);
  if (!user.id) return sendError(res, 401, { message: "Unauthorized" });

  const rawHistory: unknown = req.body?.history;
  const history: ChatMessage[] = Array.isArray(rawHistory)
    ? (rawHistory as any[])
        .filter(
          (m) =>
            m &&
            typeof m === "object" &&
            (m.role === "user" || m.role === "assistant") &&
            typeof m.content === "string",
        )
        .map((m) => ({ role: m.role, content: m.content }))
    : [];

  const body: SearchRequest = {
    query: typeof req.body?.query === "string" ? req.body.query : "",
    history,
    sessionId: typeof req.body?.sessionId === "string" ? req.body.sessionId : undefined,
    context:
      req.body?.context && typeof req.body.context === "object"
        ? {
            currentPage:
              typeof req.body.context.currentPage === "string"
                ? req.body.context.currentPage
                : undefined,
            activeRole:
              typeof req.body.context.activeRole === "string"
                ? req.body.context.activeRole
                : undefined,
          }
        : undefined,
  };

  const result = await runSearch(user, body);
  if (result.audit) {
    void logPrompt({ userId: user.id, endpoint: "search", businessId: result.audit.businessId, prompt: body.query, audit: result.audit });
  }
  if (!result.ok) {
    return sendFailure(res, result);
  }
  return res.json(result.data);
}, { code: "AI_INTERNAL_ERROR" });

// Primer content — served directly (no LLM round-trip). Audience-filtered by
// the caller's effective role via getPrimer / listPrimersForRole.
export const listPrimers = handle("Failed to load help articles", async (req, res) => {
  if (!isAiSearchEnabled()) {
    return sendError(res, 404, { message: "Not found", code: "AI_DISABLED" });
  }
  const user: AuthUser = aiUser(req);
  if (!user.id) return sendError(res, 401, { message: "Unauthorized" });
  const scope = await resolveSearchScope(user);
  if (scope.kind === "denied") {
    return sendError(res, scope.status, { message: scope.message, code: "FORBIDDEN" });
  }
  const primers = listPrimersForRole(scope.role);
  return res.json({
    items: primers.map((p) => ({ slug: p.slug, title: p.title, summary: p.summary, updated: p.updated })),
  });
});

// ------------------------------------------------------------------
// Session CRUD. Every route ownership-guards on req.user.id via the
// sessions module (getSessionWithMessages / renameSession / archiveSession
// return null / false on foreign or missing ids). We uniformly 404 to
// avoid leaking session existence across users.
// ------------------------------------------------------------------
export const listSearchSessions = handle("Failed to load sessions", async (req, res) => {
  if (!isAiSearchEnabled()) {
    return sendError(res, 404, { message: "Not found", code: "AI_DISABLED" });
  }
  const user: AuthUser = aiUser(req);
  if (!user.id) return sendError(res, 401, { message: "Unauthorized" });
  const scope = await resolveSearchScope(user);
  if (scope.kind === "denied") {
    return sendError(res, scope.status, { message: scope.message, code: "FORBIDDEN" });
  }
  const includeArchived = req.query?.includeArchived === "true";
  const items = await listSessionsForUser(user.id, {
    role: scope.role,
    includeArchived,
    feature: "search",
  });
  return res.json({ items });
});

export const createSearchSession = handle("Could not create session", async (req, res) => {
  if (!isAiSearchEnabled()) {
    return sendError(res, 404, { message: "Not found", code: "AI_DISABLED" });
  }
  const user: AuthUser = aiUser(req);
  if (!user.id) return sendError(res, 401, { message: "Unauthorized" });
  const scope = await resolveSearchScope(user);
  if (scope.kind === "denied") {
    return sendError(res, scope.status, { message: scope.message, code: "FORBIDDEN" });
  }
  const created = await createSession({
    userId: user.id,
    businessId: scope.businessId ?? null,
    role: scope.role,
    title: typeof req.body?.title === "string" ? req.body.title : undefined,
  });
  return res.status(201).json(created);
}, { code: "AI_INTERNAL_ERROR" });

export const getSearchSession = handle("Failed to load the session", async (req, res) => {
  if (!isAiSearchEnabled()) {
    return sendError(res, 404, { message: "Not found", code: "AI_DISABLED" });
  }
  const user: AuthUser = aiUser(req);
  if (!user.id) return sendError(res, 401, { message: "Unauthorized" });
  const id = String(req.params.id || "").trim();
  if (!id) return sendError(res, 404, { message: "Session not found", code: "SESSION_NOT_FOUND" });
  const data = await getSessionWithMessages(id, user.id);
  if (!data) return sendError(res, 404, { message: "Session not found", code: "SESSION_NOT_FOUND" });
  return res.json(data);
});

export const renameSearchSession = handle("Failed to rename the session", async (req, res) => {
  if (!isAiSearchEnabled()) {
    return sendError(res, 404, { message: "Not found", code: "AI_DISABLED" });
  }
  const user: AuthUser = aiUser(req);
  if (!user.id) return sendError(res, 401, { message: "Unauthorized" });
  const id = String(req.params.id || "").trim();
  if (!id) return sendError(res, 404, { message: "Session not found", code: "SESSION_NOT_FOUND" });
  const title = typeof req.body?.title === "string" ? req.body.title.trim() : "";
  if (!title) return sendError(res, 400, { message: "Title required", code: "TITLE_REQUIRED" });
  const ok = await renameSession(id, user.id, title);
  if (!ok) return sendError(res, 404, { message: "Session not found", code: "SESSION_NOT_FOUND" });
  return res.json({ id, title: title.slice(0, 60) });
});

export const deleteSearchSession = handle("Failed to delete the session", async (req, res) => {
  if (!isAiSearchEnabled()) {
    return sendError(res, 404, { message: "Not found", code: "AI_DISABLED" });
  }
  const user: AuthUser = aiUser(req);
  if (!user.id) return sendError(res, 401, { message: "Unauthorized" });
  const id = String(req.params.id || "").trim();
  if (!id) return sendError(res, 404, { message: "Session not found", code: "SESSION_NOT_FOUND" });
  const ok = await archiveSession(id, user.id);
  if (!ok) return sendError(res, 404, { message: "Session not found", code: "SESSION_NOT_FOUND" });
  return res.json({ id, archived: true });
});

export const getPrimerBySlug = handle("Failed to load the help article", async (req, res) => {
  if (!isAiSearchEnabled()) {
    return sendError(res, 404, { message: "Not found", code: "AI_DISABLED" });
  }
  const user: AuthUser = aiUser(req);
  if (!user.id) return sendError(res, 401, { message: "Unauthorized" });
  const scope = await resolveSearchScope(user);
  if (scope.kind === "denied") {
    return sendError(res, scope.status, { message: scope.message, code: "FORBIDDEN" });
  }
  const slug = String(req.params.slug || "").trim();
  const primer = slug ? getPrimer(slug, scope.role) : null;
  if (!primer) {
    return sendError(res, 404, { message: "Primer not found", code: "PRIMER_NOT_FOUND" });
  }
  return res.json({
    slug: primer.slug,
    title: primer.title,
    summary: primer.summary,
    updated: primer.updated,
    body: primer.body,
  });
});
