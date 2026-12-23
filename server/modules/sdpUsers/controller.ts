/** SDP staff accounts and their invitations. */
import type { Response } from "express";
import bcrypt from "bcrypt";
import * as OTPAuth from "otpauth";
import { insertSdpUserInviteSchema } from "@shared/schema";
import { emailService, getEmailBaseUrl } from "../../emailService";
import { clientErrorMessage } from "../../lib/dbError";
import { generateInviteToken, SDP_INVITE_TTL_MS } from "../../lib/inviteTokens";
import { toPublicUser } from "../../lib/publicUser";
import { canManageSdpRole, checkSdpUserUpdate, updateSdpUserSchema } from "../../lib/sdpUsers";
import { storage } from "../../storage";
import * as twoFactorAuth from "../../twoFactorAuth";

// Invite new SDP user
export async function inviteSdpUser(req: any, res: Response) {
  try {
    const userId = req.user?.id;
    const userSdpRole = req.user?.sdpRole;
    
    const data = insertSdpUserInviteSchema.parse(req.body);
    
    // Admin users can only invite agents, not other admins or super admins
    if (!canManageSdpRole(userSdpRole, data.sdpRole)) {
      return res.status(403).json({ message: "Admin users can only invite agents" });
    }
    
    // Check if user with this email already exists. This endpoint is gated
    // to SDP admins so we surface the conflict directly rather than the
    // enumeration-safe silent success used on public signup routes.
    const existingUser = await storage.getUserByEmail(data.email);
    if (existingUser) {
      return res.status(409).json({ message: `A user with the email ${data.email} already exists.` });
    }

    // Check if there's already a pending invite for this email
    const existingInvite = await storage.getSdpUserInviteByEmail(data.email);
    if (existingInvite && !existingInvite.acceptedAt) {
      return res.status(409).json({ message: `An invitation is already pending for ${data.email}. Use Resend Invitation on the User Management page to send a fresh link.` });
    }
    
    const token = generateInviteToken();
    const expiresAt = new Date(Date.now() + SDP_INVITE_TTL_MS);
    
    const invite = await storage.createSdpUserInvite({
      ...data,
      invitedByUserId: userId,
      token,
      expiresAt
    });
    
    // Send invitation email
    try {
      await emailService.sendSdpUserInvite(
        data.email,
        token,
        req.user.name,
        data.sdpRole
      );
    } catch (emailError: any) {
      console.error('Failed to send invitation email:', emailError);
      // Continue anyway - they can copy the link
    }
    
    res.json({ 
      message: "Invitation sent successfully",
      inviteId: invite.id,
      inviteLink: `${getEmailBaseUrl()}/invite/${token}`
    });
  } catch (error: any) {
    console.error("Error creating SDP user invitation:", error);
    if (error.name === 'ZodError') {
      const firstError = error.errors?.[0];
      const message = firstError 
        ? `${firstError.path.join('.')}: ${firstError.message}`
        : "Validation failed";
      return res.status(400).json({ message });
    }
    res.status(400).json({ message: clientErrorMessage(error, "Failed to create invitation") });
  }
}

// Get invitation details by token (public endpoint for invite page)
export async function getSdpUserInvite(req: any, res: Response) {
  try {
    const { token } = req.params;
    
    const invite = await storage.getSdpUserInviteByToken(token);
    if (!invite) {
      return res.status(404).json({ message: "Invalid invitation token" });
    }
    
    if (invite.acceptedAt) {
      return res.status(400).json({ message: "Invitation already accepted" });
    }
    
    if (invite.expiresAt < new Date()) {
      return res.status(400).json({ message: "Invitation expired" });
    }
    
    // Return limited info (don't expose sensitive data)
    res.json({
      email: invite.email,
      firstName: invite.firstName,
      lastName: invite.lastName,
      phoneNumber: invite.phoneNumber,
      sdpRole: invite.sdpRole,
    });
  } catch (error: any) {
    console.error("Error fetching invitation:", error);
    res.status(500).json({ message: "Failed to fetch invitation" });
  }
}

// Accept invitation - SDP users set up password and 2FA
export async function acceptSdpUserInvite(req: any, res: Response) {
  try {
    const { token, password, totpSecret, totpVerificationCode } = req.body;
    
    // Validate required fields
    if (!token || !password || !totpSecret || !totpVerificationCode) {
      return res.status(400).json({ message: "Missing required fields" });
    }
    
    // Validate password strength (minimum 8 characters)
    if (password.length < 8) {
      return res.status(400).json({ message: "Password must be at least 8 characters long" });
    }
    
    // Get invitation details
    const invite = await storage.getSdpUserInviteByToken(token);
    if (!invite) {
      return res.status(404).json({ message: "Invalid invitation token" });
    }
    
    if (invite.acceptedAt) {
      return res.status(400).json({ message: "Invitation already accepted" });
    }
    
    if (invite.expiresAt < new Date()) {
      return res.status(400).json({ message: "Invitation expired" });
    }
    
    // Verify the TOTP code before proceeding
    // The totpSecret from frontend is a base32 string, need to convert to Secret object
    const secret = OTPAuth.Secret.fromBase32(totpSecret);
    const totp = new OTPAuth.TOTP({
      secret: secret,
      label: `SDP Global Pay (${invite.email})`,
      issuer: 'SDP Global Pay',
      algorithm: 'SHA1',
      digits: 6,
      period: 30,
    });
    
    const isValidCode = totp.validate({ token: totpVerificationCode, window: 2 }) !== null;
    if (!isValidCode) {
      return res.status(400).json({ message: "Invalid verification code. Please check your authenticator app and try again." });
    }
    
    // An invite never touches an account that already exists (it would hand the
    // link holder that account's 2FA).
    if (await storage.getUserByEmail(invite.email)) {
      return res.status(409).json({ message: "An account with this email already exists. Ask an SDP admin to update it.", code: "ACCOUNT_EXISTS" });
    }

    // Hash the password
    const passwordHash = await bcrypt.hash(password, 10);
    
    // Encrypt the TOTP secret
    const encryptedTotpSecret = twoFactorAuth.encrypt(totpSecret);
    
    const backupCodes = twoFactorAuth.generateBackupCodes(10);
    const hashedBackupCodes = await twoFactorAuth.hashBackupCodes(backupCodes);
    
    const user = await storage.createUser({
      email: invite.email,
      firstName: invite.firstName,
      lastName: invite.lastName,
      phoneNumber: invite.phoneNumber,
      userType: 'sdp_internal',
      sdpRole: invite.sdpRole,
      accessibleCountries: invite.accessibleCountries,
      accessibleBusinessIds: invite.accessibleBusinessIds,
      passwordHash,
      emailVerified: true, // SDP users are pre-verified via invitation
      isActive: true
    });
    
    // Enable 2FA for the user
    // First create the 2FA record with the TOTP secret
    await storage.upsertUserTwoFactorAuth({
      userId: user.id,
      method: 'totp',
      totpSecret: encryptedTotpSecret,
      isEnabled: false // Will be enabled in next step
    });
    
    // Then enable 2FA and add backup codes
    await storage.enableUserTwoFactorAuth(user.id, hashedBackupCodes);
    
    // Mark invitation as accepted
    await storage.updateSdpUserInvite(invite.id, { acceptedAt: new Date() });
    
    // Send the SDP account-ready welcome email — fires once, the moment the invite is
    // accepted + 2FA is set up. Failures are logged but don't fail the registration.
    if (user.email) {
      try {
        await emailService.sendSdpAccountReadyEmail(user.email, invite.firstName);
        console.log('SDP account-ready email sent to:', user.email);
      } catch (emailError: any) {
        console.error('Failed to send SDP account-ready email:', emailError);
      }
    }
    
    res.json({ 
      message: "Account created successfully",
      userId: user.id,
      backupCodes // Return backup codes to user (they should save these)
    });
  } catch (error: any) {
    console.error("Error accepting invitation:", error);
    res.status(400).json({ message: "Failed to create account" });
  }
}

// List SDP users
export async function listSdpUsers(req: any, res: Response) {
  try {
    const userSdpRole = req.user?.sdpRole;
    
    const users = await storage.getSdpUsers();
    
    // Admin users can only see agents and themselves
    const filteredUsers = userSdpRole === 'sdp_admin' 
      ? users.filter(user => user.sdpRole === 'sdp_agent' || user.id === req.user.id)
      : users;
    
    res.json(filteredUsers.map(toPublicUser));
  } catch (error: any) {
    console.error("Error fetching SDP users:", error);
    res.status(500).json({ message: "Failed to fetch users" });
  }
}

// List pending SDP user invitations
export async function listPendingInvites(req: any, res: Response) {
  try {
    const userSdpRole = req.user?.sdpRole;
    
    const invites = await storage.getPendingSdpUserInvites();
    
    // Admin users can only see agent invitations
    const filteredInvites = userSdpRole === 'sdp_admin' 
      ? invites.filter(invite => invite.sdpRole === 'sdp_agent')
      : invites;
    
    // The token is the invitation itself: it only ever goes out by email.
    res.json(filteredInvites.map(({ token: _token, ...invite }: any) => invite));
  } catch (error: any) {
    console.error("Error fetching pending SDP user invitations:", error);
    res.status(500).json({ message: "Failed to fetch pending invitations" });
  }
}

// Resend invitation email
export async function resendInvite(req: any, res: Response) {
  try {
    const { id } = req.params;
    const userSdpRole = req.user?.sdpRole;
    
    const invite = await storage.getSdpUserInviteById(id);
    if (!invite) {
      return res.status(404).json({ message: "Invitation not found" });
    }
    
    // Admin users can only resend agent invitations
    if (!canManageSdpRole(userSdpRole, invite.sdpRole)) {
      return res.status(403).json({ message: "Cannot resend this invitation" });
    }
    
    if (invite.acceptedAt) {
      return res.status(400).json({ message: "Invitation already accepted" });
    }
    
    // A resend always produces a working link, including when the original
    // has expired: rotate the token and the expiry, persist, then email the
    // new token. `sendEmail` returns false instead of throwing, so on a
    // failed send the previous values go back and the caller is told.
    const previous = { token: invite.token, expiresAt: invite.expiresAt };
    const token = generateInviteToken();
    const expiresAt = new Date(Date.now() + SDP_INVITE_TTL_MS);
    await storage.updateSdpUserInvite(invite.id, { token, expiresAt });

    let sent = false;
    try {
      sent = await emailService.sendSdpUserInvite(invite.email, token, req.user.name, invite.sdpRole);
    } catch (emailError: any) {
      console.error('Failed to resend invitation email:', emailError?.message || emailError);
    }
    if (!sent) {
      await storage.updateSdpUserInvite(invite.id, previous);
      return res.status(502).json({ message: "Could not send the invitation email. The invitation was left unchanged.", code: "EMAIL_SEND_FAILED" });
    }
    res.json({ message: "Invitation resent successfully", expiresAt });
  } catch (error: any) {
    console.error("Error resending invitation:", error);
    res.status(400).json({ message: "Failed to resend invitation" });
  }
}

// Update SDP user
export async function updateSdpUser(req: any, res: Response) {
  try {
    const { id } = req.params;
    const parsed = updateSdpUserSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      return res.status(400).json({ message: "Only the name, role, access and status of a user can be changed here." });
    }
    const updates = parsed.data;

    const targetUser = await storage.getSdpUserById(id);
    if (!targetUser) {
      return res.status(404).json({ message: "User not found" });
    }
    
    const refusal = checkSdpUserUpdate(req.user, targetUser, updates);
    if (refusal) return res.status(403).json({ message: refusal });

    // A role, scope or status change ends the person's sessions; a rename does not.
    const { firstName: _first, lastName: _last, ...accessUpdates } = updates;
    void _first; void _last;
    const updatedUser = Object.keys(accessUpdates).length > 0
      ? await storage.updateUserAndEndSessions(id, updates)
      : await storage.updateSdpUser(id, updates);
    res.json(toPublicUser(updatedUser));
  } catch (error: any) {
    console.error("Error updating SDP user:", error);
    res.status(400).json({ message: "Failed to update user" });
  }
}
