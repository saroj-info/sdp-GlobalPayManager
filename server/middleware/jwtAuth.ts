import jwt from 'jsonwebtoken';
import { RequestHandler } from 'express';
import type { User } from '@shared/schema';
import { logError } from "../lib/logger";
import { sendError } from "../lib/result";
import { sdpCanAccessAny } from '../lib/agentScope';
import { named } from './named';
import { getSessionState, isSessionCurrent } from '../lib/sessionState';

// JWT secret from environment or default for development
if (process.env.NODE_ENV === 'production' && !process.env.JWT_SECRET) {
  throw new Error('CRITICAL SECURITY ERROR: JWT_SECRET must be set in production.');
}
const JWT_SECRET = process.env.JWT_SECRET || 'development-jwt-secret-change-in-production';
const JWT_EXPIRY = '24h'; // Tokens expire in 24 hours
const PENDING_2FA_EXPIRY = '5m'; // Pending 2FA tokens expire in 5 minutes

declare global {
  namespace Express {
    interface Request {
      user?: any; // set by jwtAuthMiddleware
    }
  }
}

export interface JWTPayload {
  id: string;
  email: string;
  userType: string;
  name: string;
  sdpRole?: string | null;
  accessibleCountries?: string[];
  accessibleBusinessIds?: string[];
  activeRole?: string;        // Dual-role: the role the session is currently acting as. Defaults to userType.
  availableRoles?: string[];  // Dual-role: roles this user may switch between ([userType] plus addedRole when set).
  tokenVersion: number;       // users.tokenVersion when issued; an older value is refused
  type: 'auth' | 'pending_2fa'; // Distinguish between full auth and pending 2FA
}

/** The token fields of a `users` row, for createAuthToken / createPending2FASession. */
export function tokenFieldsFor(user: User, activeRole?: string | null) {
  return {
    id: user.id,
    email: user.email ?? '',
    userType: user.userType ?? '',
    name: `${user.firstName ?? ''} ${user.lastName ?? ''}`.trim(),
    sdpRole: user.sdpRole,
    accessibleCountries: user.accessibleCountries ?? undefined,
    accessibleBusinessIds: user.accessibleBusinessIds ?? undefined,
    activeRole: activeRole ?? user.userType ?? undefined,
    availableRoles: computeAvailableRoles(user),
    tokenVersion: user.tokenVersion,
  };
}

/**
 * Create a full authentication JWT token
 */
export function createAuthToken(userData: {
  id: string;
  email: string;
  userType: string;
  name: string;
  sdpRole?: string | null;
  accessibleCountries?: string[];
  accessibleBusinessIds?: string[];
  activeRole?: string;
  availableRoles?: string[];
  tokenVersion: number;
}): { token: string; userData: JWTPayload } {
  const payload: JWTPayload = {
    ...userData,
    type: 'auth',
  };

  const token = jwt.sign(payload, JWT_SECRET, {
    expiresIn: JWT_EXPIRY,
  });

  return { token, userData: payload };
}

/**
 * Create a pending 2FA session token (short-lived)
 */
export function createPending2FASession(userData: {
  id: string;
  email: string;
  userType: string;
  name: string;
  sdpRole?: string | null;
  accessibleCountries?: string[];
  accessibleBusinessIds?: string[];
  activeRole?: string;
  availableRoles?: string[];
  tokenVersion: number;
}): string {
  const payload: JWTPayload = {
    ...userData,
    type: 'pending_2fa',
  };

  const token = jwt.sign(payload, JWT_SECRET, {
    expiresIn: PENDING_2FA_EXPIRY,
  });

  return token;
}

/**
 * Verify a JWT token and return the payload
 */
export function verifyToken(token: string): JWTPayload | null {
  try {
    const payload = jwt.verify(token, JWT_SECRET, { algorithms: ['HS256'] }) as JWTPayload;
    return payload;
  } catch (error) {
    // An expired or forged token is an everyday case (TokenExpiredError is a JsonWebTokenError).
    if (!(error instanceof jwt.JsonWebTokenError)) {
      logError('Token verification error', error);
    }
    return null;
  }
}

/**
 * Get pending 2FA session data from token
 */
export function getPending2FASession(pendingToken: string): JWTPayload | null {
  const payload = verifyToken(pendingToken);
  
  if (payload && payload.type === 'pending_2fa') {
    return payload;
  }
  
  return null;
}

/**
 * Middleware to verify JWT authentication
 */
export const jwtAuthMiddleware: RequestHandler = async (req, res, next) => {
  const authHeader = req.headers.authorization;
  
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return sendError(res, 401, { message: 'Unauthorized - No token' });
  }

  const token = authHeader.replace('Bearer ', '');
  const payload = verifyToken(token);

  if (!payload || payload.type !== 'auth') {
    return sendError(res, 401, { message: 'Unauthorized - Invalid token' });
  }

  try {
    if (!isSessionCurrent(payload.tokenVersion, await getSessionState(payload.id))) {
      return sendError(res, 401, { message: 'Unauthorized - Session ended' });
    }
  } catch (error: any) {
    logError('Session check failed', error);
    return sendError(res, 503, { message: 'Service temporarily unavailable. Please try again.' });
  }

  // Attach user to request (matching expected format with userId field).
  //
  // Dual-role: `userType` is OVERLOADED with the EFFECTIVE (active) role so that
  // every existing authorization branch (`req.user.userType === ...`)
  // transparently follows the active view with no per-branch edits. This enforces
  // strict isolation — in worker view the user is treated exactly as a worker
  // everywhere; in business view, exactly as a business. `primaryRole` preserves
  // the immutable account type for the few places that genuinely need it
  // (e.g. the role-switch / profile-setup endpoints).
  const active = effectiveRole(payload);
  (req as any).user = {
    id: payload.id,
    userId: payload.id, // Add userId for backward compatibility
    email: payload.email,
    userType: active,           // EFFECTIVE role (overloaded)
    primaryRole: payload.userType,
    name: payload.name,
    isAuthenticated: true,
    sdpRole: payload.sdpRole,
    accessibleCountries: payload.accessibleCountries || [],
    accessibleBusinessIds: payload.accessibleBusinessIds || [],
    activeRole: active,
    availableRoles: payload.availableRoles || [payload.userType],
  };

  next();
};

/**
 * Get authenticated user from JWT token
 */
export async function getUserFromToken(token: string): Promise<any | null> {
  const payload = verifyToken(token);
  
  if (!payload || payload.type !== 'auth') {
    return null;
  }
  if (!isSessionCurrent(payload.tokenVersion, await getSessionState(payload.id))) return null;

  return {
    id: payload.id,
    email: payload.email,
    // Overload `userType` with the EFFECTIVE (active) role so the ~129 frontend
    // `user.userType` reads transparently follow the active view. `primaryRole`
    // preserves the immutable account type for the switcher / settings UI.
    userType: effectiveRole(payload),
    primaryRole: payload.userType,
    activeRole: payload.activeRole || payload.userType,
    availableRoles: payload.availableRoles || [payload.userType],
    name: payload.name,
    firstName: payload.name.split(' ')[0],
    lastName: payload.name.split(' ').slice(1).join(' ') || '',
    sdpRole: payload.sdpRole,
    accessibleCountries: payload.accessibleCountries || [],
    accessibleBusinessIds: payload.accessibleBusinessIds || [],
  };
}

/**
 * Dual-role: the role the request should be authorized as.
 * SDP internal users are NEVER switchable — always 'sdp_internal'.
 * Otherwise the session's activeRole, falling back to the primary userType
 * (so tokens issued before this feature keep working).
 */
export function effectiveRole(user: { userType: string; activeRole?: string | null }): string {
  if (user.userType === 'sdp_internal') return 'sdp_internal';
  return user.activeRole || user.userType;
}

/**
 * Dual-role: the set of roles a user may switch between.
 * SDP internal is single-role. Otherwise [userType] plus addedRole when present.
 */
export function computeAvailableRoles(user: { userType?: string | null; addedRole?: string | null }): string[] {
  const primary = user.userType || 'business_user';
  if (primary === 'sdp_internal') return ['sdp_internal'];
  const roles = [primary];
  if (user.addedRole && user.addedRole !== primary) roles.push(user.addedRole);
  return roles;
}

// Role-based middleware for SDP internal users
export const requireSdpRole = (allowedRoles: string | string[]): RequestHandler => {
  const roles = Array.isArray(allowedRoles) ? allowedRoles : [allowedRoles];
  return named(`requireSdpRole(${roles.join('|')})`, (req: any, res, next) => {
    const user = req.user;

    if (!user) {
      return sendError(res, 401, { message: 'Unauthorized' });
    }

    if (user.userType !== 'sdp_internal') {
      return sendError(res, 403, { message: 'Access denied - SDP internal users only' });
    }

    if (!roles.includes(user.sdpRole)) {
      return sendError(res, 403, { message: 'Access denied - Insufficient role permissions' });
    }

    next();
  });
};

export const canAccessBusiness = (user: any, businessId: string): boolean => {
  if (user.userType !== 'sdp_internal') return false;
  return sdpCanAccessAny(user, businessId); // admins: all; agents: only assigned businesses
};
