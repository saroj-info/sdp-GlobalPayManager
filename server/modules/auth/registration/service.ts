/** Signup, worker invitation lookup and email verification. */
import bcrypt from "bcrypt";
import crypto from "crypto";
import { z } from "zod";
import { logError } from "../../../lib/logger";
import { emailService } from "../../../emailService";
import { fail, ok, type Result } from "../../../lib/result";
import { hashToken } from "../../../lib/tokens";
import { storage } from "../../../storage";
import { workerInvitations } from "../../workforce";

// Worker invite token lookup — returns pre-fill data for the signup form (public, no auth)
export async function getWorkerInvite({ params }: { params: Record<string, string> }): Promise<Result> {
  const { token } = params;
  if (!token) return fail(400, { message: 'Token is required' });

  const lookup = await workerInvitations.lookupInvitation(token);
  if (!lookup.ok) {
    return fail(lookup.status, { message: lookup.message, code: lookup.code });
  }
  const worker = lookup.worker;

  // Return only the data needed to pre-fill the signup form
  return ok({
    firstName: worker.firstName,
    lastName: worker.lastName,
    email: worker.email,
    phoneNumber: worker.phoneNumber || '',
  });
}

// Signup endpoint
export async function signup({ body }: { body: any }): Promise<Result> {
  const signupSchema = z.object({
    accountType: z.enum(['contractor', 'enterprise', 'agency']),
    firstName: z.string().min(1),
    lastName: z.string().min(1),
    email: z.string().email(),
    password: z.string()
      .min(8, "Password must be at least 8 characters long")
      .regex(/(?=.*[a-z])/, "Password must contain at least one lowercase letter")
      .regex(/(?=.*[A-Z])/, "Password must contain at least one uppercase letter")
      .regex(/(?=.*\d)/, "Password must contain at least one number"),
    confirmPassword: z.string(),
    company: z.string().optional(),
    jobTitle: z.string().optional(),
    country: z.string().optional(),
    phoneNumber: z.string().optional(),
    teamSize: z.string().optional(),
    agreedToTerms: z.boolean().refine(val => val === true, {
      message: "You must agree to the terms and conditions"
    }),
    marketingEmails: z.boolean().optional(),
    inviteToken: z.string().optional(), // present when signing up via business invite link
  }).refine((data) => data.password === data.confirmPassword, {
    message: "Passwords do not match",
    path: ["confirmPassword"],
  });

  const data = signupSchema.parse(body);

  // ── INVITE TOKEN FLOW ──────────────────────────────────────────────────
  // When a business (or SDP admin) adds a worker they receive an invite link
  // with a token. In this case we must NOT create a new worker record —
  // we link the new users row to the existing workers row.
  if (data.inviteToken) {
    const lookup = await workerInvitations.lookupInvitation(data.inviteToken);
    if (!lookup.ok) {
      return fail(lookup.status, { message: lookup.message, code: lookup.code });
    }
    const existingWorker = lookup.worker;
    if (existingWorker.userId) {
      return fail(400, { message: 'This invitation has already been used.' });
    }

    // Check email matches (safety check — prevents token-sharing abuse)
    if (existingWorker.email.toLowerCase() !== data.email.toLowerCase()) {
      return fail(400, { message: 'The email address does not match the invitation.' });
    }

    // Check no user already exists for this email
    const existingUser = await storage.getUserByEmail(data.email);
    if (existingUser) {
      return fail(400, { message: 'An account with this email already exists.' });
    }

    const saltRounds = 12;
    const passwordHash = await bcrypt.hash(data.password, saltRounds);
    const emailVerificationToken = crypto.randomBytes(32).toString('hex');
    const emailVerificationTokenHash = crypto.createHash('sha256').update(emailVerificationToken).digest('hex');
    const emailVerificationExpiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
    const userId = crypto.randomBytes(16).toString('hex');

    // Create users row only
    const user = await storage.upsertUser({
      id: userId,
      email: data.email,
      firstName: data.firstName,
      lastName: data.lastName,
      userType: 'worker',
      passwordHash,
      emailVerified: false,
      emailVerificationToken: emailVerificationTokenHash,
      emailVerificationExpiresAt,
      isActive: true,
    });

    // Link existing worker row to new user, clear invite token
    await storage.updateWorkerProfile(existingWorker.id, {
      userId,
      firstName: data.firstName,
      lastName: data.lastName,
      phoneNumber: data.phoneNumber || existingWorker.phoneNumber || '',
      invitationToken: null,
      invitationTokenExpiresAt: null,
      onboardingCompleted: false,
    });

    try {
      await emailService.sendEmailVerification(data.email, data.firstName, emailVerificationToken);
    } catch (emailError: any) {
      logError('Failed to send verification email after invite signup', emailError);
    }

    return ok({
      message: "Account created successfully",
      user: { id: user.id, email: user.email, firstName: user.firstName, lastName: user.lastName, userType: user.userType },
    });
  }
  // ── END INVITE TOKEN FLOW ──────────────────────────────────────────────

  // Check if user with this email already exists
  const existingUser = await storage.getUserByEmail(data.email);
  if (existingUser) {
    // Don't reveal that user already exists - use generic response to prevent enumeration
    return ok({
      message: "Account registration completed. If this is a new email address, you will receive a welcome email shortly."
    });
  }

  // Convert country code to country ID if provided
  let countryId: string | null = null;
  if (data.country) {
    const allCountries = await storage.getAllCountries();
    const country = allCountries.find(c => c.code === data.country);
    if (!country) {
      return fail(400, { message: "Invalid country selected" });
    }
    countryId = country.id;
  }

  const userId = crypto.randomBytes(16).toString('hex');
  const saltRounds = 12;
  const passwordHash = await bcrypt.hash(data.password, saltRounds);
  const emailVerificationToken = crypto.randomBytes(32).toString('hex');
  const emailVerificationTokenHash = crypto.createHash('sha256').update(emailVerificationToken).digest('hex');
  const emailVerificationExpiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
  const userType = data.accountType === 'contractor' ? 'worker' : 'business_user';

  let user;
  try {
    user = await storage.upsertUser({
      id: userId,
      email: data.email,
      firstName: data.firstName,
      lastName: data.lastName,
      userType: userType as any,
      passwordHash: passwordHash,
      emailVerified: false,
      emailVerificationToken: emailVerificationTokenHash,
      emailVerificationExpiresAt: emailVerificationExpiresAt,
      isActive: true
    });

    // If contractor self-signup (no invite), create a new worker record
    if (data.accountType === 'contractor') {
      await storage.createWorker({
        userId: userId,
        firstName: data.firstName,
        lastName: data.lastName,
        email: data.email,
        phoneNumber: data.phoneNumber || '',
        countryId: countryId,
        workerType: 'contractor',
        personalDetailsCompleted: false,
        bankDetailsCompleted: false,
        onboardingCompleted: false
      });
    }

    if (data.accountType === 'enterprise' || data.accountType === 'agency') {
      if (data.company) {
        await storage.createBusiness({
          name: data.company,
          ownerId: userId,
          accessibleCountries: countryId ? [countryId] : []
        });
      }
    }

  } catch (dbError: any) {
    logError("Database error during signup", dbError);
    try {
      if (user) await storage.updateUserAndEndSessions(user.id, { isActive: false });
    } catch (cleanupError: any) {
      logError("Error during signup cleanup", cleanupError);
    }
    return fail(500, {
      message: "Failed to create account. Please try again.",
      error: "Database error during account creation"
    });
  }

  try {
    if (data.accountType === 'contractor') {
      await emailService.sendContractorRegistrationConfirmation(data.email, data.firstName);
    }
    // For business signups (enterprise/agency) the welcome email is sent
    // after the user verifies their email — see /api/verify-email/:token below.
    await emailService.sendEmailVerification(data.email, data.firstName, emailVerificationToken);
  } catch (emailError: any) {
    logError('Failed to send welcome or verification email', emailError);
  }

  return ok({
    message: "Account created successfully",
    user: {
      id: user.id,
      email: user.email,
      firstName: user.firstName,
      lastName: user.lastName,
      userType: user.userType
    }
  });
}

// Resend email verification endpoint
export async function resendVerification({ body }: { body: any }): Promise<Result> {
  const { email } = body;
  
  if (!email) {
    return fail(400, { message: "Email address is required" });
  }

  // Find user by email
  const user = await storage.getUserByEmail(email);
  
  // Generic response to prevent email enumeration
  const genericResponse = { message: "If the email address is registered and unverified, a verification email has been sent." };
  
  if (!user) {
    // Don't reveal that the user doesn't exist
    return ok(genericResponse);
  }

  // Check if email is already verified
  if (user.emailVerified) {
    // Don't reveal that the email is already verified
    return ok(genericResponse);
  }

  // Rate limiting: check if token was created in the last 5 minutes
  // emailVerificationExpiresAt is 24 hours from token creation, so we can calculate when token was created
  if (user.emailVerificationExpiresAt) {
    const tokenCreatedAt = new Date(user.emailVerificationExpiresAt.getTime() - 24 * 60 * 60 * 1000);
    const fiveMinutesAgo = new Date(Date.now() - 5 * 60 * 1000);
    
    if (tokenCreatedAt > fiveMinutesAgo) {
      return fail(429, { 
        message: "Please wait a few minutes before requesting another verification email." 
      });
    }
  }

  // Generate new verification token and hash it
  const emailVerificationToken = crypto.randomBytes(32).toString('hex');
  const emailVerificationTokenHash = crypto.createHash('sha256').update(emailVerificationToken).digest('hex');
  const emailVerificationExpiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000); // 24 hours

  // Update user with new hashed token
  await storage.upsertUser({
    ...user,
    emailVerificationToken: emailVerificationTokenHash,
    emailVerificationExpiresAt: emailVerificationExpiresAt
  });

  // Send verification email (use plaintext token in email, not the hash)
  try {
    await emailService.sendEmailVerification(
      user.email ?? '',
      user.firstName ?? '',
      emailVerificationToken
    );
  } catch (emailError: any) {
    logError('Failed to send verification email', emailError);
    // Still return success to prevent email enumeration
  }

  return ok(genericResponse);
}

/** Confirms a login email change from the link sent to the new address. Returns the query for the login page. */
export async function confirmEmailChange(token: string): Promise<string> {
  const user = await storage.getUserByPendingEmailToken(hashToken(token));
  if (!user?.pendingEmail || !user.pendingEmailExpiresAt || user.pendingEmailExpiresAt < new Date()) {
    return "verification_error=invalid";
  }
  const taken = await storage.getUserByEmail(user.pendingEmail);
  if (taken && taken.id !== user.id) return "verification_error=invalid";
  await storage.updateUserAndEndSessions(user.id, {
    email: user.pendingEmail,
    emailVerified: true,
    pendingEmail: null,
    pendingEmailTokenHash: null,
    pendingEmailExpiresAt: null,
  });
  return "verified=true";
}

/** Verifies a new account's email address. Returns the query for the login page. */
export async function verifyEmail(token: string): Promise<string> {
  const user = await storage.getUserByEmailVerificationToken(hashToken(token));
  if (!user) return "verification_error=invalid";
  if (user.emailVerificationExpiresAt && new Date() > user.emailVerificationExpiresAt) {
    return `verification_error=expired&email=${encodeURIComponent(user.email || '')}`;
  }
  if (user.emailVerified) return "verified=already";

  await storage.updateSdpUser(user.id, { emailVerified: true });

  // Contractors get their welcome email at signup; business users only once the address is confirmed.
  if (user.userType === 'business_user' && user.email && user.firstName) {
    try {
      await emailService.sendBusinessRegistrationConfirmation(user.email, user.firstName, 'enterprise');
    } catch (error) {
      logError('Failed to send post-verification welcome email', error);
    }
  }
  return "verified=true";
}
