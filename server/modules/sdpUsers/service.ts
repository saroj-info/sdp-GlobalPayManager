/** SDP staff accounts and their invitations. */
import bcrypt from "bcrypt";
import * as OTPAuth from "otpauth";
import { insertSdpUserInviteSchema } from "@shared/schema";
import { logError } from "../../lib/logger";
import { emailService, getEmailBaseUrl } from "../../emailService";
import { generateInviteToken, SDP_INVITE_TTL_MS } from "../../lib/inviteTokens";
import { toPublicUser } from "../../lib/publicUser";
import { fail, ok, type Result } from "../../lib/result";
import { canManageSdpRole, checkSdpUserUpdate, updateSdpUserSchema } from "../../lib/sdpUsers";
import { storage } from "../../storage";
import * as twoFactorAuth from "../auth/twoFactor/twoFactorAuth";

// Invite new SDP user
export async function inviteSdpUser({ actor, body }: { actor: any; body: any }): Promise<Result> {
  const userId = actor?.id;
  const userSdpRole = actor?.sdpRole;
  
  const data = insertSdpUserInviteSchema.parse(body);
  
  // Admin users can only invite agents, not other admins or super admins
  if (!canManageSdpRole(userSdpRole, data.sdpRole)) {
    return fail(403, { message: "Admin users can only invite agents" });
  }
  
  // Check if user with this email already exists. This endpoint is gated
  // to SDP admins so we surface the conflict directly rather than the
  // enumeration-safe silent success used on public signup routes.
  const existingUser = await storage.getUserByEmail(data.email);
  if (existingUser) {
    return fail(409, { message: `A user with the email ${data.email} already exists.` });
  }

  // Check if there's already a pending invite for this email
  const existingInvite = await storage.getSdpUserInviteByEmail(data.email);
  if (existingInvite && !existingInvite.acceptedAt) {
    return fail(409, { message: `An invitation is already pending for ${data.email}. Use Resend Invitation on the User Management page to send a fresh link.` });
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
      actor.name,
      data.sdpRole
    );
  } catch (emailError: any) {
    logError('Failed to send invitation email', emailError);
    // Continue anyway - they can copy the link
  }
  
  return ok({ 
    message: "Invitation sent successfully",
    inviteId: invite.id,
    inviteLink: `${getEmailBaseUrl()}/invite/${token}`
  });
}

// Get invitation details by token (public endpoint for invite page)
export async function getSdpUserInvite({ params }: { params: Record<string, string> }): Promise<Result> {
  const { token } = params;
  
  const invite = await storage.getSdpUserInviteByToken(token);
  if (!invite) {
    return fail(404, { message: "Invalid invitation token" });
  }
  
  if (invite.acceptedAt) {
    return fail(400, { message: "Invitation already accepted" });
  }
  
  if (invite.expiresAt < new Date()) {
    return fail(400, { message: "Invitation expired" });
  }
  
  // Return limited info (don't expose sensitive data)
  return ok({
    email: invite.email,
    firstName: invite.firstName,
    lastName: invite.lastName,
    phoneNumber: invite.phoneNumber,
    sdpRole: invite.sdpRole,
  });
}

// Accept invitation - SDP users set up password and 2FA
export async function acceptSdpUserInvite({ body }: { body: any }): Promise<Result> {
  const { token, password, totpSecret, totpVerificationCode } = body;
  
  // Validate required fields
  if (!token || !password || !totpSecret || !totpVerificationCode) {
    return fail(400, { message: "Missing required fields" });
  }
  
  // Validate password strength (minimum 8 characters)
  if (password.length < 8) {
    return fail(400, { message: "Password must be at least 8 characters long" });
  }
  
  // Get invitation details
  const invite = await storage.getSdpUserInviteByToken(token);
  if (!invite) {
    return fail(404, { message: "Invalid invitation token" });
  }
  
  if (invite.acceptedAt) {
    return fail(400, { message: "Invitation already accepted" });
  }
  
  if (invite.expiresAt < new Date()) {
    return fail(400, { message: "Invitation expired" });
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
    return fail(400, { message: "Invalid verification code. Please check your authenticator app and try again." });
  }
  
  // An invite never touches an account that already exists (it would hand the
  // link holder that account's 2FA).
  if (await storage.getUserByEmail(invite.email)) {
    return fail(409, { message: "An account with this email already exists. Ask an SDP admin to update it.", code: "ACCOUNT_EXISTS" });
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
      console.log(`SDP account-ready email sent to user ${user.id}`);
    } catch (emailError: any) {
      logError('Failed to send SDP account-ready email', emailError);
    }
  }
  
  return ok({ 
    message: "Account created successfully",
    userId: user.id,
    backupCodes // Return backup codes to user (they should save these)
  });
}

// List SDP users
export async function listSdpUsers({ actor }: { actor: any }): Promise<Result> {
  const userSdpRole = actor?.sdpRole;
  
  const users = await storage.getSdpUsers();
  
  // Admin users can only see agents and themselves
  const filteredUsers = userSdpRole === 'sdp_admin' 
    ? users.filter(user => user.sdpRole === 'sdp_agent' || user.id === actor.id)
    : users;
  
  return ok(filteredUsers.map(toPublicUser));
}

// List pending SDP user invitations
export async function listPendingInvites({ actor }: { actor: any }): Promise<Result> {
  const userSdpRole = actor?.sdpRole;
  
  const invites = await storage.getPendingSdpUserInvites();
  
  // Admin users can only see agent invitations
  const filteredInvites = userSdpRole === 'sdp_admin' 
    ? invites.filter(invite => invite.sdpRole === 'sdp_agent')
    : invites;
  
  // The token is the invitation itself: it only ever goes out by email.
  return ok(filteredInvites.map(({ token: _token, ...invite }: any) => invite));
}

// Resend invitation email
export async function resendInvite({ params, actor }: { params: Record<string, string>; actor: any }): Promise<Result> {
  const { id } = params;
  const userSdpRole = actor?.sdpRole;
  
  const invite = await storage.getSdpUserInviteById(id);
  if (!invite) {
    return fail(404, { message: "Invitation not found" });
  }
  
  // Admin users can only resend agent invitations
  if (!canManageSdpRole(userSdpRole, invite.sdpRole)) {
    return fail(403, { message: "Cannot resend this invitation" });
  }
  
  if (invite.acceptedAt) {
    return fail(400, { message: "Invitation already accepted" });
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
    sent = await emailService.sendSdpUserInvite(invite.email, token, actor.name, invite.sdpRole);
  } catch (emailError: any) {
    logError('Failed to resend invitation email', emailError);
  }
  if (!sent) {
    await storage.updateSdpUserInvite(invite.id, previous);
    return fail(502, { message: "Could not send the invitation email. The invitation was left unchanged.", code: "EMAIL_SEND_FAILED" });
  }
  return ok({ message: "Invitation resent successfully", expiresAt });
}

// Update SDP user
export async function updateSdpUser({ params, body, actor }: { params: Record<string, string>; body: any; actor: any }): Promise<Result> {
  const { id } = params;
  const parsed = updateSdpUserSchema.safeParse(body ?? {});
  if (!parsed.success) {
    return fail(400, { message: "Only the name, role, access and status of a user can be changed here." });
  }
  const updates = parsed.data;

  const targetUser = await storage.getSdpUserById(id);
  if (!targetUser) {
    return fail(404, { message: "User not found" });
  }
  
  const refusal = checkSdpUserUpdate(actor, targetUser, updates);
  if (refusal) return fail(403, { message: refusal });

  // A role, scope or status change ends the person's sessions; a rename does not.
  const { firstName: _first, lastName: _last, ...accessUpdates } = updates;
  void _first; void _last;
  const updatedUser = Object.keys(accessUpdates).length > 0
    ? await storage.updateUserAndEndSessions(id, updates)
    : await storage.updateSdpUser(id, updates);
  return ok(toPublicUser(updatedUser));
}
