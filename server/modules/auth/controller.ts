/** Signed-in user, login, logout and switching between roles. */
import type { Request, Response } from "express";
import bcrypt from "bcrypt";
import crypto from "crypto";
import { z } from "zod";
import { isAuAwardsEnabled, isPayInterpretationEnabled } from "../../featureFlags";
import {
  computeAvailableRoles,
  createAuthToken,
  createPending2FASession,
  getUserFromToken,
  tokenFieldsFor,
} from "../../middleware/jwtAuth";
import { storage } from "../../storage";
import { getUserTwoFactorAuth, isDeviceTrusted, trustedDeviceCookieName } from "../../twoFactorAuth";
import { isAiEnabled } from "../ai";
import { isAiCountryIntelEnabled } from "../ai/countryIntel";
import { isAiRoleSuggestEnabled } from "../ai/roleSuggest";
import { isAiSearchEnabled } from "../ai/search";
import { businessesService } from "../businessProfile";
import { isLoginRateLimited, recordLoginAttempt } from "./loginAttempts";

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

// Password-based login endpoint
export async function login(req: any, res: Response) {
  try {
    const loginSchema = z.object({
      email: z.string().min(1, "Email or username is required"),
      password: z.string().min(1, "Password is required")
    });

    const { email: identifier, password } = loginSchema.parse(req.body);

    // Check rate limiting for this identifier and IP
    const clientIP = req.ip || req.connection.remoteAddress || 'unknown';
    // Per account and address, so one caller cannot lock somebody else out.
    const identifierKey = `identifier:${identifier.trim().toLowerCase()}|${clientIP}`;
    const ipKey = `ip:${clientIP}`;
    
    const identifierRateLimit = isLoginRateLimited(identifierKey);
    const ipRateLimit = isLoginRateLimited(ipKey);
    
    if (identifierRateLimit.limited || ipRateLimit.limited) {
      const remainingTime = Math.max(identifierRateLimit.remainingTime || 0, ipRateLimit.remainingTime || 0);
      return res.status(429).json({ 
        message: `Too many login attempts. Please try again in ${Math.ceil(remainingTime / 60)} minutes.` 
      });
    }

    // Find user by email or username (ID)
    // First check if identifier looks like an email
    let user;
    if (identifier.includes('@')) {
      // Looks like an email - search by email
      user = await storage.getUserByEmail(identifier);
    } else {
      // Looks like a username - try to find by ID
      // First try as-is (in case it's the full ID like 'test-user-sdpultimateadmin')
      user = await storage.getUser(identifier);
      
      // If not found and doesn't start with 'test-user-', try prepending it
      if (!user && !identifier.startsWith('test-user-')) {
        user = await storage.getUser(`test-user-${identifier}`);
      }
    }
    
    if (!user) {
      // Record failed attempt and return generic error to prevent enumeration
      recordLoginAttempt(identifierKey, false);
      recordLoginAttempt(ipKey, false);
      return res.status(401).json({ message: "Invalid email or password" });
    }

    // Special authentication for super admin - check against SUPER_ADMIN_PASSWORD secret
    let isPasswordValid = false;
    if (user.id === 'test-user-sdpultimateadmin' || user.id === 'sdpultimateadmin') {
      const superAdminPassword = process.env.SUPER_ADMIN_PASSWORD;
      if (superAdminPassword) {
        // Equal-length digests, compared in constant time.
        const digest = (v: string) => crypto.createHash('sha256').update(v).digest();
        isPasswordValid = crypto.timingSafeEqual(digest(password), digest(superAdminPassword));
      } else {
        // Fall back to database hash if secret not set
        isPasswordValid = user.passwordHash ? await bcrypt.compare(password, user.passwordHash) : false;
      }
    } else {
      // For all other users, verify password using bcrypt against database hash
      if (!user.passwordHash) {
        recordLoginAttempt(identifierKey, false);
        recordLoginAttempt(ipKey, false);
        return res.status(401).json({ message: "Invalid email or password" });
      }
      isPasswordValid = await bcrypt.compare(password, user.passwordHash);
    }
    
    if (!isPasswordValid) {
      // Record failed attempt
      recordLoginAttempt(identifierKey, false);
      recordLoginAttempt(ipKey, false);
      return res.status(401).json({ message: "Invalid email or password" });
    }

    // Deactivated accounts get the same answer as a wrong password.
    if (user.isActive === false) {
      recordLoginAttempt(identifierKey, false);
      recordLoginAttempt(ipKey, false);
      return res.status(401).json({ message: "Invalid email or password" });
    }

    // Record successful attempt (clears rate limiting)
    recordLoginAttempt(identifierKey, true);
    recordLoginAttempt(ipKey, true);

    // Check if email is verified (optional enforcement - can be made stricter)
    if (!user.emailVerified) {
      return res.status(403).json({ 
        message: "Please verify your email address before logging in. Check your inbox for a verification link.",
        requiresEmailVerification: true,
        email: user.email
      });
    }

    // Check if user has 2FA enabled (especially for SDP users who must have 2FA)
    const twoFactorAuth = await getUserTwoFactorAuth(user.id);

    if (twoFactorAuth && twoFactorAuth.isEnabled) {
      // Skip the prompt on a browser the user chose to trust (cookie set by verify-login).
      const trusted = await isDeviceTrusted(user.id, req.cookies?.[trustedDeviceCookieName(user.id)]);

      if (!trusted) {
        // User has 2FA enabled and this device is NOT trusted — create pending
        // session and require 2FA verification.
        const pendingToken = createPending2FASession(tokenFieldsFor(user));

        return res.json({
          message: "2FA verification required",
          requiresTwoFactor: true,
          userId: user.id,
          pendingToken
        });
      }
      // Trusted device — fall through and issue the full auth token immediately.
    }

    // No 2FA - create auth token (JWT-based)
    const { token, userData } = createAuthToken(tokenFieldsFor(user, undefined));

    // Return user info with token
    res.json({
      message: "Login successful",
      token,
      user: {
        id: user.id,
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
        userType: user.userType,
        emailVerified: user.emailVerified
      }
    });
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

// ==========================================================================
// Dual-role: switch the active role + self-service second-role setup.
//
// `userType` (primary) stays immutable; `addedRole` records the optional second
// role; the JWT's activeRole picks which one the session acts as. Every request
// is scoped to EXACTLY ONE role (see jwtAuthMiddleware overloading + the module
// scope resolvers) — worker and business data are never mixed. SDP users are
// never dual-role and cannot reach any of these endpoints.
// ==========================================================================

// Switch which role the current session acts as. Re-issues a JWT whose
// activeRole is the requested role (must be in the user's availableRoles).
export async function switchRole(req: any, res: Response) {
  try {
    const { role } = req.body ?? {};
    if (!role || typeof role !== 'string') {
      return res.status(400).json({ message: 'role is required' });
    }

    const dbUser = await storage.getUser(req.user.id);
    if (!dbUser) return res.status(404).json({ message: 'User not found' });
    if (dbUser.userType === 'sdp_internal') {
      return res.status(403).json({ message: 'SDP users cannot switch roles' });
    }

    const available = computeAvailableRoles(dbUser);
    if (!available.includes(role)) {
      return res.status(403).json({ message: 'Requested role is not available for this account' });
    }

    // Self-heal for accounts that predate the "self-worker on own business"
    // invariant. On any switch, if the user owns a business, guarantee they
    // have a worker row on it. Idempotent — no-ops when the row already
    // exists. Runs on every switch (both directions) so a worker row lands
    // regardless of which role we're moving TO.
    const ownBusiness = await storage.getBusinessByOwnerId(dbUser.id);
    if (ownBusiness) {
      await storage.ensureSelfWorkerRow(dbUser.id, ownBusiness.id, {
        firstName: dbUser.firstName || '',
        lastName: dbUser.lastName || '',
        email: dbUser.email || '',
        phoneNumber: dbUser.phoneNumber || null,
        // users table has no countryId column — worker onboarding wizard
        // will collect it. Leave null for the self-heal path.
        countryId: null,
      });
    }

    const { token } = createAuthToken(tokenFieldsFor(dbUser, role));

    return res.json({ message: 'Role switched', token, activeRole: role, availableRoles: available });
  } catch (error: any) {
    console.error('Switch role error:', error?.message || error);
    return res.status(500).json({ message: 'Failed to switch role' });
  }
}

// Worker primary -> set up a business as the second role.
export async function setupBusiness(req: any, res: Response) {
  try {
    const dbUser = await storage.getUser(req.user.id);
    if (!dbUser) return res.status(404).json({ message: 'User not found' });
    if (dbUser.userType === 'sdp_internal') return res.status(403).json({ message: 'Not allowed' });
    if (dbUser.userType !== 'worker') {
      return res.status(400).json({ message: 'Only worker accounts can set up a business' });
    }
    if (dbUser.addedRole) {
      return res.status(409).json({ message: 'You already have an additional role configured' });
    }
    // Genuine ownership check — must ask "do you OWN a business" (not
    // "are you a member of one"). Stay on getBusinessByOwnerId.
    if (await storage.getBusinessByOwnerId(dbUser.id)) {
      return res.status(409).json({ message: 'A business already exists for this account' });
    }

    const data = z.object({
      name: z.string().min(1, 'Business name is required'),
      country: z.string().optional(),
    }).parse(req.body);

    let countryId: string | null = null;
    if (data.country) {
      const allCountries = await storage.getAllCountries();
      const country = allCountries.find(c => c.code === data.country);
      if (!country) return res.status(400).json({ message: 'Invalid country selected' });
      countryId = country.id;
    }

    const createdBusiness = await storage.createBusiness({
      name: data.name,
      ownerId: dbUser.id,
      accessibleCountries: countryId ? [countryId] : [],
    });

    // Dual-role: this user is a worker who just spun up a business. Land
    // them on the new business's workforce so the business side can create
    // contracts / timesheets / invoices where they are also the worker.
    // Idempotent — if they already have a worker row with null businessId
    // (independent contractor state), it gets repurposed to this business.
    await storage.ensureSelfWorkerRow(dbUser.id, createdBusiness.id, {
      firstName: dbUser.firstName || '',
      lastName: dbUser.lastName || '',
      email: dbUser.email || '',
      phoneNumber: dbUser.phoneNumber || null,
      countryId: countryId,
    });

    const updatedUser = await storage.updateSdpUser(dbUser.id, { addedRole: 'business_user' });

    // Re-issue the token defaulting the active view to the NEW role.
    const available = computeAvailableRoles(updatedUser);
    const { token } = createAuthToken(tokenFieldsFor(updatedUser!, 'business_user'));

    return res.json({ message: 'Business created', token, activeRole: 'business_user', availableRoles: available });
  } catch (error: any) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ message: 'Validation error', errors: error.errors });
    }
    console.error('Setup business error:', error?.message || error);
    return res.status(500).json({ message: 'Failed to set up business' });
  }
}

// Business primary -> set up a worker profile (independent contractor) as the second role.
export async function setupWorker(req: any, res: Response) {
  try {
    const dbUser = await storage.getUser(req.user.id);
    if (!dbUser) return res.status(404).json({ message: 'User not found' });
    if (dbUser.userType === 'sdp_internal') return res.status(403).json({ message: 'Not allowed' });
    if (dbUser.userType !== 'business_user') {
      return res.status(400).json({ message: 'Only business accounts can set up a worker profile' });
    }
    if (dbUser.addedRole) {
      return res.status(409).json({ message: 'You already have an additional role configured' });
    }
    if (await storage.getWorkerByUserId(dbUser.id)) {
      return res.status(409).json({ message: 'A worker profile already exists for this account' });
    }

    const data = z.object({
      firstName: z.string().optional(),
      lastName: z.string().optional(),
      phoneNumber: z.string().optional(),
      country: z.string().optional(),
    }).parse(req.body);

    let countryId: string | null = null;
    if (data.country) {
      const allCountries = await storage.getAllCountries();
      const country = allCountries.find(c => c.code === data.country);
      if (!country) return res.status(400).json({ message: 'Invalid country selected' });
      countryId = country.id;
    }

    // If this business_user owns a business, land the new worker row on
    // that business's workforce so they appear as a normal worker and the
    // business side can create contracts / timesheets / invoices for them.
    // If they don't own one (edge case — team-member without ownership),
    // fall back to the historical "independent contractor" shape.
    const ownBusiness = await storage.getBusinessByOwnerId(dbUser.id);
    const workerFields = {
      firstName: data.firstName || dbUser.firstName || '',
      lastName: data.lastName || dbUser.lastName || '',
      email: dbUser.email || '',
      phoneNumber: data.phoneNumber || dbUser.phoneNumber || '',
      countryId: countryId,
    };
    if (ownBusiness) {
      await storage.ensureSelfWorkerRow(dbUser.id, ownBusiness.id, workerFields);
    } else {
      await storage.createWorker({
        userId: dbUser.id,
        businessId: null,
        ...workerFields,
        workerType: 'contractor',
        personalDetailsCompleted: false,
        bankDetailsCompleted: false,
        onboardingCompleted: false,
      } as any);
    }

    const updatedUser = await storage.updateSdpUser(dbUser.id, { addedRole: 'worker' });

    const available = computeAvailableRoles(updatedUser);
    const { token } = createAuthToken(tokenFieldsFor(updatedUser!, 'worker'));

    return res.json({ message: 'Worker profile created', token, activeRole: 'worker', availableRoles: available });
  } catch (error: any) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ message: 'Validation error', errors: error.errors });
    }
    console.error('Setup worker error:', error?.message || error);
    return res.status(500).json({ message: 'Failed to set up worker profile' });
  }
}
