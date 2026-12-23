/** Password reset and change. */
import type { Response } from "express";
import bcrypt from "bcrypt";
import crypto from "crypto";
import { z } from "zod";
import { emailService, getEmailBaseUrl } from "../../../emailService";
import { hashToken } from "../../../lib/tokens";
import { createAuthToken, tokenFieldsFor } from "../../../middleware/jwtAuth";
import { storage } from "../../../storage";

// Password Reset Routes
// Request password reset - send email with reset link
export async function requestPasswordReset(req: any, res: Response) {
  try {
    const requestSchema = z.object({
      email: z.string().email("Please enter a valid email address")
    });

    const { email } = requestSchema.parse(req.body);

    // Find user by email
    const user = await storage.getUserByEmail(email);
    
    // Always return success to prevent email enumeration
    // Even if user doesn't exist, we return success
    if (!user) {
      return res.json({ 
        message: "If an account exists with this email, you will receive password reset instructions shortly." 
      });
    }

    // Block super admin from password reset - their password is managed via SUPER_ADMIN_PASSWORD secret
    if (user.id === 'test-user-sdpultimateadmin' || user.id === 'sdpultimateadmin') {
      console.log('Password reset blocked for super admin user');
      return res.json({ 
        message: "If an account exists with this email, you will receive password reset instructions shortly." 
      });
    }

    // Generate reset token (secure random token)
    const resetToken = crypto.randomBytes(32).toString('hex');
    
    // Token expires in 1 hour
    const expiresAt = new Date(Date.now() + 60 * 60 * 1000);
    
    // Save token to database
    await storage.createPasswordResetToken(user.id, hashToken(resetToken), expiresAt);

    // Send password reset email
    const frontendUrl = getEmailBaseUrl();
    const resetLink = `${frontendUrl}/reset-password/${resetToken}`;
    
    try {
      await emailService.sendPasswordResetEmail(
        user.email!,
        user.firstName ?? '',
        resetLink
      );
      console.log('Password reset email sent to:', user.email);
    } catch (emailError: any) {
      console.error('Failed to send password reset email:', emailError);
      // Don't reveal to user that email failed - they'll retry if they don't receive it
    }

    res.json({ 
      message: "If an account exists with this email, you will receive password reset instructions shortly." 
    });
  } catch (error: any) {
    console.error("Password reset request error:", error);
    if (error instanceof z.ZodError) {
      return res.status(400).json({ 
        message: "Invalid email address", 
        errors: error.errors 
      });
    }
    res.status(500).json({ message: "Unable to process request. Please try again." });
  }
}

// Reset password with token
export async function resetPassword(req: any, res: Response) {
  try {
    const resetSchema = z.object({
      token: z.string().min(1, "Reset token is required"),
      password: z.string().min(8, "Password must be at least 8 characters long")
    });

    const { token, password } = resetSchema.parse(req.body);

    // Hash the new password
    const passwordHash = await bcrypt.hash(password, 10);

    // Reset password (this also validates token and expiry)
    const success = await storage.resetPassword(hashToken(token), passwordHash);

    if (!success) {
      return res.status(400).json({ 
        message: "Invalid or expired reset token. Please request a new password reset." 
      });
    }

    res.json({ message: "Password reset successful. You can now log in with your new password." });
  } catch (error: any) {
    console.error("Password reset error:", error);
    if (error instanceof z.ZodError) {
      return res.status(400).json({ 
        message: "Invalid input", 
        errors: error.errors 
      });
    }
    res.status(500).json({ message: "Unable to reset password. Please try again." });
  }
}

// Change password (authenticated). Verifies current password, then sets a new one.
export async function changePassword(req: any, res: Response) {
  try {
    const userId = req.user?.id;
    const schema = z.object({
      currentPassword: z.string().min(1, 'Current password is required'),
      newPassword: z.string().min(8, 'New password must be at least 8 characters'),
    });
    const { currentPassword, newPassword } = schema.parse(req.body);
    if (currentPassword === newPassword) {
      return res.status(400).json({ message: 'New password must be different from current password' });
    }
    const user = await storage.getUser(userId);
    if (!user || !user.passwordHash) {
      return res.status(400).json({ message: 'Cannot change password for this account' });
    }
    const ok = await bcrypt.compare(currentPassword, user.passwordHash);
    if (!ok) {
      return res.status(401).json({ message: 'Current password is incorrect' });
    }
    const newHash = await bcrypt.hash(newPassword, 10);
    // Ends every session, so this one gets a new token.
    const updated = await storage.updatePasswordHash(userId, newHash);
    const { token } = createAuthToken(tokenFieldsFor(updated, req.user.activeRole));
    res.json({ message: 'Password updated successfully', token });
  } catch (error: any) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ message: error.errors[0]?.message || 'Invalid input' });
    }
    console.error('Change password error:', error);
    res.status(500).json({ message: 'Failed to update password' });
  }
}
