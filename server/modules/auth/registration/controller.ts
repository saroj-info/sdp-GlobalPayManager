/** Signup, worker invitation lookup and email verification. */
import type { Response } from "express";
import crypto from "crypto";
import { z } from "zod";
import { emailService, getEmailBaseUrl } from "../../../emailService";
import { sendResult } from "../../../lib/result";
import { hashToken } from "../../../lib/tokens";
import { storage } from "../../../storage";
import * as service from "./service";

export async function getWorkerInvite(req: any, res: Response) {
  try {
    return sendResult(res, await service.getWorkerInvite({ params: req.params }));
  } catch (error: any) {
    console.error('Worker invite lookup error:', error);
    res.status(500).json({ message: 'Internal server error' });
  }
}

export async function signup(req: any, res: Response) {
  try {
    return sendResult(res, await service.signup({ body: req.body }));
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

export async function resendVerification(req: any, res: Response) {
  try {
    return sendResult(res, await service.resendVerification({ body: req.body }));
  } catch (error: any) {
    console.error("Resend verification error:", error);
    res.status(500).json({ message: "Unable to process request. Please try again." });
  }
}
