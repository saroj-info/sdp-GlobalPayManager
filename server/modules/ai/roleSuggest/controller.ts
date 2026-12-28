/** Request handlers; the URLs and access checks are in routes.ts. */
import { sendError, sendFailure } from "../../../lib/result";
import { handle } from "../../../middleware/errorHandler";
import { isAiRoleSuggestEnabled } from "../openaiClient";
import { aiUser, logPrompt } from "../request";
import { suggestRoleDescription } from "./service";

const FEATURE = "role-suggest";

export const suggestDescription = handle("Suggestion failed", async (req, res) => {
  if (!isAiRoleSuggestEnabled()) {
    return sendError(res, 404, { message: "Not found", code: "AI_DISABLED" });
  }
  const user = aiUser(req);
  if (!user.id) return sendError(res, 401, { message: "Unauthorized" });

  const body = {
    roleTitle: typeof req.body?.roleTitle === "string" ? req.body.roleTitle : "",
  };

  const result = await suggestRoleDescription(user, body);
  if (result.audit) {
    void logPrompt({
      userId: user.id,
      endpoint: FEATURE,
      businessId: result.audit.businessId,
      prompt: body.roleTitle,
      audit: result.audit,
    });
  }
  if (!result.ok) {
    return sendFailure(res, result);
  }
  return res.json(result.data);
}, { code: "AI_INTERNAL_ERROR" });
