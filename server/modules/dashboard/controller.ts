/** Request handlers; the URLs and access checks are in routes.ts. */
import { sendError, sendFailure } from "../../lib/result";
import { handle } from "../../middleware/errorHandler";
import { getDashboardSummary } from "./service";

export const getSummary = handle("Failed to load dashboard summary", async (req, res) => {
  const userId = req.user?.id;
  if (!userId) return sendError(res, 401, { message: "Unauthorized" });

  const result = await getDashboardSummary({
    id: userId,
    userType: req.user?.userType,
    activeRole: req.user?.activeRole,
    availableRoles: req.user?.availableRoles,
    sdpRole: req.user?.sdpRole ?? null,
    accessibleBusinessIds: req.user?.accessibleBusinessIds ?? [],
  });
  if (!result.ok) return sendFailure(res, result);
  return res.json(result.data);
});
