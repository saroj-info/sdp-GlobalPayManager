/** Signup, worker invitation lookup and email verification. */
import type { Response } from "express";
import bcrypt from "bcrypt";
import crypto from "crypto";
import { z } from "zod";
import { emailService, getEmailBaseUrl } from "../../../emailService";
import { hashToken } from "../../../lib/tokens";
import { storage } from "../../../storage";
import { workerInvitations } from "../../workforce";

// Worker invite token lookup — returns pre-fill data for the signup form (public, no auth)
export async function getWorkerInvite(req: any, res: Response) {
  try {
    const { token } = req.params;
    if (!token) return res.status(400).json({ message: 'Token is required' });

    const lookup = await workerInvitations.lookupInvitation(token);
    if (!lookup.ok) {
      return res.status(lookup.status).json({ message: lookup.message, code: lookup.code });
    }
    const worker = lookup.worker;

    // Return only the data needed to pre-fill the signup form
    res.json({
      firstName: worker.firstName,
      lastName: worker.lastName,
      email: worker.email,
      phoneNumber: worker.phoneNumber || '',
    });
  } catch (error: any) {
    console.error('Worker invite lookup error:', error);
    res.status(500).json({ message: 'Internal server error' });
  }
}

// Signup endpoint
export async function signup(req: any, res: Response) {
  try {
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

    const data = signupSchema.parse(req.body);

    // ── INVITE TOKEN FLOW ──────────────────────────────────────────────────
    // When a business (or SDP admin) adds a worker they receive an invite link
    // with a token. In this case we must NOT create a new worker record —
    // we link the new users row to the existing workers row.
    if (data.inviteToken) {
      const lookup = await workerInvitations.lookupInvitation(data.inviteToken);
      if (!lookup.ok) {
        return res.status(lookup.status).json({ message: lookup.message, code: lookup.code });
      }
      const existingWorker = lookup.worker;
      if (existingWorker.userId) {
        return res.status(400).json({ message: 'This invitation has already been used.' });
      }

      // Check email matches (safety check — prevents token-sharing abuse)
      if (existingWorker.email.toLowerCase() !== data.email.toLowerCase()) {
        return res.status(400).json({ message: 'The email address does not match the invitation.' });
      }

      // Check no user already exists for this email
      const existingUser = await storage.getUserByEmail(data.email);
      if (existingUser) {
        return res.status(400).json({ message: 'An account with this email already exists.' });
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
        console.error('Failed to send verification email after invite signup:', emailError);
      }

      return res.json({
        message: "Account created successfully",
        user: { id: user.id, email: user.email, firstName: user.firstName, lastName: user.lastName, userType: user.userType },
      });
    }
    // ── END INVITE TOKEN FLOW ──────────────────────────────────────────────

    // Check if user with this email already exists
    const existingUser = await storage.getUserByEmail(data.email);
    if (existingUser) {
      // Don't reveal that user already exists - use generic response to prevent enumeration
      return res.status(200).json({
        message: "Account registration completed. If this is a new email address, you will receive a welcome email shortly."
      });
    }

    // Convert country code to country ID if provided
    let countryId: string | null = null;
    if (data.country) {
      const allCountries = await storage.getAllCountries();
      const country = allCountries.find(c => c.code === data.country);
      if (!country) {
        return res.status(400).json({ message: "Invalid country selected" });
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

    let user, worker, business;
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
        worker = await storage.createWorker({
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
          business = await storage.createBusiness({
            name: data.company,
            ownerId: userId,
            accessibleCountries: countryId ? [countryId] : []
          });
        }
      }

    } catch (dbError: any) {
      console.error("Database error during signup:", dbError);
      try {
        if (user) await storage.updateUserAndEndSessions(user.id, { isActive: false });
      } catch (cleanupError: any) {
        console.error("Error during signup cleanup:", cleanupError);
      }
      return res.status(500).json({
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
      console.error('Failed to send welcome or verification email:', emailError);
    }

    res.json({
      message: "Account created successfully",
      user: {
        id: user.id,
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
        userType: user.userType
      }
    });
  } catch (error: any) {
    console.error("Signup error:", error);
    if (error instanceof z.ZodError) {
      return res.status(400).json({
        message: "Validation error",
        errors: error.errors
      });
    }
    res.status(500).json({ message: "Internal server error" });
  }
}

// Confirms a login email change from the link sent to the new address.
export async function confirmEmailChange(req: any, res: Response) {
  const login = `${getEmailBaseUrl()}/login`;
  try {
    const user = await storage.getUserByPendingEmailToken(hashToken(String(req.params.token)));
    if (!user?.pendingEmail || !user.pendingEmailExpiresAt || user.pendingEmailExpiresAt < new Date()) {
      return res.redirect(`${login}?verification_error=invalid`);
    }
    const taken = await storage.getUserByEmail(user.pendingEmail);
    if (taken && taken.id !== user.id) return res.redirect(`${login}?verification_error=invalid`);
    await storage.updateUserAndEndSessions(user.id, {
      email: user.pendingEmail,
      emailVerified: true,
      pendingEmail: null,
      pendingEmailTokenHash: null,
      pendingEmailExpiresAt: null,
    });
    return res.redirect(`${login}?verified=true`);
  } catch (error: any) {
    console.error('Email change confirmation error:', error?.message || error);
    return res.redirect(`${login}?verification_error=error`);
  }
}

// Email verification endpoint
export async function verifyEmail(req: any, res: Response) {
  const frontendUrl = getEmailBaseUrl();

  try {
    const { token } = req.params;

    if (!token) {
      return res.redirect(`${frontendUrl}/login?verification_error=invalid`);
    }

    const providedTokenHash = crypto.createHash('sha256').update(token).digest('hex');

    const user = await storage.getUserByEmailVerificationToken(providedTokenHash);

    if (!user) {
      return res.redirect(`${frontendUrl}/login?verification_error=invalid`);
    }

    if (user.emailVerificationExpiresAt && new Date() > user.emailVerificationExpiresAt) {
      return res.redirect(`${frontendUrl}/login?verification_error=expired&email=${encodeURIComponent(user.email || '')}`);
    }

    if (user.emailVerified) {
      return res.redirect(`${frontendUrl}/login?verified=already`);
    }

    await storage.updateSdpUser(user.id, { emailVerified: true });

    // Send the "Welcome to SDP Global Pay" email AFTER verification for business users.
    // (Contractors get their welcome email at signup; business users get it here
    //  so they don't receive a welcome before they've actually confirmed the address.)
    if (user.userType === 'business_user' && user.email && user.firstName) {
      try {
        await emailService.sendBusinessRegistrationConfirmation(
          user.email,
          user.firstName,
          'enterprise'
        );
      } catch (welcomeEmailError: any) {
        console.error('Failed to send post-verification welcome email:', welcomeEmailError);
        // Don't fail verification if the welcome email fails to send
      }
    }

    return res.redirect(`${frontendUrl}/login?verified=true`);
  } catch (error: any) {
    console.error("Email verification error:", error);
    return res.redirect(`${frontendUrl}/login?verification_error=error`);
  }
}

// Resend email verification endpoint
export async function resendVerification(req: any, res: Response) {
  try {
    const { email } = req.body;
    
    if (!email) {
      return res.status(400).json({ message: "Email address is required" });
    }

    // Find user by email
    const user = await storage.getUserByEmail(email);
    
    // Generic response to prevent email enumeration
    const genericResponse = { message: "If the email address is registered and unverified, a verification email has been sent." };
    
    if (!user) {
      // Don't reveal that the user doesn't exist
      return res.status(200).json(genericResponse);
    }

    // Check if email is already verified
    if (user.emailVerified) {
      // Don't reveal that the email is already verified
      return res.status(200).json(genericResponse);
    }

    // Rate limiting: check if token was created in the last 5 minutes
    // emailVerificationExpiresAt is 24 hours from token creation, so we can calculate when token was created
    if (user.emailVerificationExpiresAt) {
      const tokenCreatedAt = new Date(user.emailVerificationExpiresAt.getTime() - 24 * 60 * 60 * 1000);
      const fiveMinutesAgo = new Date(Date.now() - 5 * 60 * 1000);
      
      console.log(`Rate limit check - Token created: ${tokenCreatedAt}, Five minutes ago: ${fiveMinutesAgo}`);
      
      if (tokenCreatedAt > fiveMinutesAgo) {
        console.log('Rate limit triggered - too soon to resend');
        return res.status(429).json({ 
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
      console.error('Failed to send verification email:', emailError);
      // Still return success to prevent email enumeration
    }

    res.json(genericResponse);
  } catch (error: any) {
    console.error("Resend verification error:", error);
    res.status(500).json({ message: "Unable to process request. Please try again." });
  }
}
