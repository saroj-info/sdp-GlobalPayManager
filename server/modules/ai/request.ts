/** Helpers shared by the AI controllers: who is calling, and the audit row of each model call. */
import { createHash } from "crypto";
import { aiPromptLog } from "@shared/schema";
import { db } from "../../db";
import { logError } from "../../lib/logger";
import type { AuthUser } from "./search/types";

export function aiUser(req: any): AuthUser {
  return {
    id: req.user?.id,
    userType: req.user?.userType,
    activeRole: req.user?.activeRole,
    availableRoles: req.user?.availableRoles,
    sdpRole: req.user?.sdpRole,
    accessibleBusinessIds: req.user?.accessibleBusinessIds,
    accessibleCountries: req.user?.accessibleCountries,
  };
}

export interface PromptAudit {
  model: string;
  inputTokens: number;
  outputTokens: number;
  latencyMs: number;
  toolCalls: unknown[];
  resultStatus: "ok" | "validation_failed" | "upstream_error" | "unauthorized";
}

/** Writes one `ai_prompt_log` row. Never throws, so callers do not wait for it (`void logPrompt(…)`). */
export async function logPrompt({ userId, businessId, endpoint, prompt, audit }: {
  userId: string;
  businessId?: string;
  endpoint: string;
  prompt: string;
  audit: PromptAudit;
}): Promise<void> {
  try {
    await db.insert(aiPromptLog).values({
      userId,
      businessId: businessId ?? null,
      endpoint,
      model: audit.model,
      promptHash: createHash("sha256").update(prompt).digest("hex").slice(0, 16),
      promptPreview: prompt.slice(0, process.env.AI_LOG_FULL_PROMPTS === "true" ? 8000 : 200),
      inputTokens: audit.inputTokens,
      outputTokens: audit.outputTokens,
      toolCalls: audit.toolCalls,
      latencyMs: audit.latencyMs,
      resultStatus: audit.resultStatus,
    });
  } catch (error) {
    logError(`[ai/${endpoint}] audit log insert failed`, error);
  }
}
