/** Request handlers; the URLs and access checks are in routes.ts. */
import { sendError, sendFailure } from "../../../lib/result";
import { handle } from "../../../middleware/errorHandler";
import { isAiEnabled } from "../openaiClient";
import { aiUser, logPrompt } from "../request";
import { listWorkers } from "../../workforce";
import { resolveDraftScope } from "./authorize";
import { draftContractFromPrompt } from "./service";
import type { AuthUser, ChatMessage, ContractChatRequest, DraftAudit, ResolveWorkerRequest } from "./types";

export const draftContract = handle("Failed to draft contract", async (req, res) => {
  if (!isAiEnabled()) {
    return sendError(res, 404, { message: "Not found", code: "AI_DISABLED" });
  }

  const user: AuthUser = aiUser(req);
  if (!user.id) return sendError(res, 401, { message: "Unauthorized" });

  const rawMessages: unknown = req.body?.messages;
  const messages: ChatMessage[] = Array.isArray(rawMessages)
    ? (rawMessages as any[])
        .filter((m) => m && typeof m === "object" && (m.role === "user" || m.role === "assistant") && typeof m.content === "string")
        .map((m) => ({ role: m.role, content: m.content }))
    : [];

  const rawStep = req.body?.currentStep;
  const currentStep =
    rawStep === 1 || rawStep === 2 || rawStep === 3 || rawStep === 4 ? rawStep : undefined;

  const body: ContractChatRequest = {
    messages,
    currentDraft: req.body?.currentDraft,
    currentStep,
  };

  // Audit-log preview = the last user message (or empty).
  const lastUser = [...messages].reverse().find((m) => m.role === "user");
  const auditPreview = lastUser?.content ?? "";

  const result = await draftContractFromPrompt(user, body);

  if (result.audit) {
    // Fire-and-forget — never let logging block the response.
    void logPrompt({ userId: user.id, businessId: result.audit.businessId, endpoint: "contract-draft", prompt: auditPreview, audit: result.audit });
  }

  if (!result.ok) {
    return sendFailure(res, result);
  }
  return res.json(result.data);
}, { code: "AI_INTERNAL_ERROR" });

// Email-based resolution used when the AI reports a duplicate name.
// Scope enforcement matches the draft endpoint: business_user callers are
// pinned to their JWT's business; sdp_internal callers must pass businessId.
export const resolveWorkerByEmail = handle("Failed to resolve worker", async (req, res) => {
  if (!isAiEnabled()) {
    return sendError(res, 404, { message: "Not found", code: "AI_DISABLED" });
  }

  const user: AuthUser = {
    id: req.user?.id,
    userType: req.user?.userType,
    activeRole: req.user?.activeRole,
    availableRoles: req.user?.availableRoles,
    sdpRole: req.user?.sdpRole ?? null,
    accessibleBusinessIds: req.user?.accessibleBusinessIds ?? [],
  };
  if (!user.id) return sendError(res, 401, { message: "Unauthorized" });

  const body: ResolveWorkerRequest = {
    email: typeof req.body?.email === "string" ? req.body.email.trim() : "",
    businessId: typeof req.body?.businessId === "string" ? req.body.businessId : undefined,
  };
  if (!body.email) {
    return sendError(res, 400, { message: "Email is required", code: "EMAIL_REQUIRED" });
  }

  const scope = await resolveDraftScope(user, { requestedBusinessId: body.businessId });
  if (scope.kind === "denied") {
    return sendError(res, scope.status, { message: scope.message, code: "FORBIDDEN" });
  }

  let effectiveBusinessId: string | undefined;
  if (scope.role === "business_user") {
    effectiveBusinessId = scope.businessId;
  } else {
    effectiveBusinessId = body.businessId;
    if (!effectiveBusinessId) {
      return sendError(res, 400, {
        message: "businessId is required for SDP internal callers",
        code: "BUSINESS_ID_REQUIRED",
      });
    }
  }

  const started = Date.now();
  const listResult = await listWorkers(user, {
    page: 1,
    pageSize: 5,
    search: body.email,
    sortBy: "name",
  });
  const latencyMs = Date.now() - started;

  const items = listResult.ok ? listResult.data.items : [];
  const emailLc = body.email.toLowerCase();
  const matches = items.filter(
    (w: any) => (w.email ?? "").toLowerCase() === emailLc && w.businessId === effectiveBusinessId,
  );

  const audit: DraftAudit = {
    model: "-",
    inputTokens: 0,
    outputTokens: 0,
    latencyMs,
    toolCalls: [],
    resultStatus: matches.length === 1 ? "ok" : "validation_failed",
  };
  void logPrompt({
    userId: user.id,
    businessId: effectiveBusinessId,
    endpoint: "resolve-worker",
    prompt: body.email,
    audit,
  });

  if (matches.length === 0) {
    return sendError(res, 404, { message: "No worker with that email in this company", code: "NOT_FOUND" });
  }
  if (matches.length > 1) {
    return sendError(res, 409, { message: "Multiple workers share this email", code: "MULTIPLE_MATCHES" });
  }

  const w = matches[0];
  return res.json({
    workerId: w.id,
    workerName: `${w.firstName ?? ""} ${w.lastName ?? ""}`.trim(),
  });
}, { code: "AI_INTERNAL_ERROR" });
