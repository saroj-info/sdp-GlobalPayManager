/** Signed-in user, login, logout and switching between roles. */
import type { Request, Response } from "express";
import { z } from "zod";
import { isAuAwardsEnabled, isPayInterpretationEnabled } from "../../featureFlags";
import { sendResult } from "../../lib/result";
import { getUserFromToken } from "../../middleware/jwtAuth";
import { isAiEnabled } from "../ai";
import { isAiCountryIntelEnabled } from "../ai/countryIntel";
import { isAiRoleSuggestEnabled } from "../ai/roleSuggest";
import { isAiSearchEnabled } from "../ai/search";
import { businessesService } from "../businessProfile";
import * as service from "./service";

// JWT-based auth endpoint for getting current user
export async function getCurrentUser(req: any, res: Response) {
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

  return res.status(401).json({ message: 'Unauthorized - No token' });
}

export async function login(req: any, res: Response) {
  try {
    return sendResult(res, await service.login({ body: req.body, ip: req.ip || req.connection.remoteAddress || 'unknown', cookies: req.cookies }));
  } catch (error: any) {
    console.error("Login error:", error);
    if (error instanceof z.ZodError) {
      return res.status(400).json({ 
        message: "Invalid input", 
        errors: error.errors 
      });
    }
    res.status(500).json({ message: "Unable to process login. Please try again." });
  }
}

// Logout endpoint
// The client drops its token; there is nothing to end here. (A trusted browser stays trusted.)
export function logout(_req: Request, res: Response) {
  res.json({ message: "Logout successful" });
}

export async function switchRole(req: any, res: Response) {
  try {
    return sendResult(res, await service.switchRole({ body: req.body, actor: req.user }));
  } catch (error: any) {
    console.error('Switch role error:', error?.message || error);
    return res.status(500).json({ message: 'Failed to switch role' });
  }
}

export async function setupBusiness(req: any, res: Response) {
  try {
    return sendResult(res, await service.setupBusiness({ actor: req.user, body: req.body }));
  } catch (error: any) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ message: 'Validation error', errors: error.errors });
    }
    console.error('Setup business error:', error?.message || error);
    return res.status(500).json({ message: 'Failed to set up business' });
  }
}

export async function setupWorker(req: any, res: Response) {
  try {
    return sendResult(res, await service.setupWorker({ actor: req.user, body: req.body }));
  } catch (error: any) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ message: 'Validation error', errors: error.errors });
    }
    console.error('Setup worker error:', error?.message || error);
    return res.status(500).json({ message: 'Failed to set up worker profile' });
  }
}
