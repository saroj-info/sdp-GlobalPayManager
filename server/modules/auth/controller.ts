/** Signed-in user, login, logout and switching between roles. */
import type { Request, Response } from "express";
import { handle } from "../../middleware/errorHandler";
import { isAuAwardsEnabled, isPayInterpretationEnabled } from "../../lib/featureFlags";
import { sendError, sendResult } from "../../lib/result";
import { getUserFromToken } from "../../middleware/jwtAuth";
import { isAiEnabled } from "../ai";
import { isAiCountryIntelEnabled } from "../ai/countryIntel";
import { isAiRoleSuggestEnabled } from "../ai/roleSuggest";
import { isAiSearchEnabled } from "../ai/search";
import { businessesService } from "../businessProfile";
import * as service from "./service";

// JWT-based auth endpoint for getting current user
export const getCurrentUser = handle("Failed to load your account", async (req, res) => {
  const authHeader = req.headers.authorization;
  
  // Try JWT auth first
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.replace('Bearer ', '');
    const userData = await getUserFromToken(token);
    
    if (userData) {
      // `business` for business users, slim `employerBusiness` for workers
      // (the sidebar shows the employer's logo). Nulls for other roles.
      const businessContext = await businessesService.resolveAuthBusinessContext(userData);

      return res.json({
        ...userData,
        ...businessContext,
        featureFlags: { aiContractDraftEnabled: isAiEnabled(), aiSearchEnabled: isAiSearchEnabled(), aiCountryIntelEnabled: isAiCountryIntelEnabled(), aiRoleSuggestEnabled: isAiRoleSuggestEnabled(), auAwardsEnabled: isAuAwardsEnabled(), payInterpretationEnabled: isPayInterpretationEnabled() },
      });
    }
  }

  return sendError(res, 401, { message: 'Unauthorized - No token' });
});

export const login = handle("Unable to process login. Please try again.", async (req, res) =>
  sendResult(res, await service.login({ body: req.body, ip: req.ip || req.connection.remoteAddress || 'unknown', cookies: req.cookies })));

// Logout endpoint
// The client drops its token; there is nothing to end here. (A trusted browser stays trusted.)
export function logout(_req: Request, res: Response) {
  res.json({ message: "Logout successful" });
}

export const switchRole = handle("Failed to switch role", async (req, res) =>
  sendResult(res, await service.switchRole({ body: req.body, actor: req.user })));

export const setupBusiness = handle("Failed to set up business", async (req, res) =>
  sendResult(res, await service.setupBusiness({ actor: req.user, body: req.body })));

export const setupWorker = handle("Failed to set up worker profile", async (req, res) =>
  sendResult(res, await service.setupWorker({ actor: req.user, body: req.body })));
