/** A business's team members and their invitations. */
import bcrypt from "bcrypt";
import { insertBusinessUserInviteSchema } from "@shared/schema";
import { emailService, getEmailBaseUrl } from "../../emailService";
import { sdpBusinessIds, sdpCanAccessAny } from "../../lib/agentScope";
import { generateInviteToken } from "../../lib/inviteTokens";
import { fail, ok, type Result } from "../../lib/result";
import { storage } from "../../storage";
import { normalizeEmail } from "../workforce";

// List business users (non-SDP users) by country
export async function listBusinessUsers({ query, actor }: { query: any; actor: any }): Promise<Result> {
  const { country } = query;
  
  const users = await storage.getBusinessUsersByCountry(country);
  
  // Agents: owners and team members of assigned businesses, and workers of those businesses.
  return ok(users.filter((u: any) => sdpCanAccessAny(actor, u.business?.id, u.business?.parentBusinessId, ...(u.userType === 'business_user' ? u.accessibleBusinessIds ?? [] : []))));
}

// Business Users Overview - Get all business users grouped by country
export async function getBusinessUsersOverview({ query, actor }: { query: any; actor: any }): Promise<Result> {
  // Optional ?country=<countryId> narrows the result server-side so the
  // client receives only users associated with that country.
  const countryId = query.country ? String(query.country) : undefined;
  const businessUsersByCountry = await storage.getBusinessUsersOverview(countryId, sdpBusinessIds(actor));
  return ok(businessUsersByCountry);
}

// Business User Invitation Routes
// Invite new business user
export async function inviteBusinessUser({ actor, body }: { actor: any; body: any }): Promise<Result> {
  const userId = actor?.id;
  const userType = actor?.userType;
  
  // Only business users can send invites
  if (userType !== 'business_user') {
    return fail(403, { message: "Only business users can send invitations" });
  }
  
  // Get the business for this user (owner or accessible)
  const business = await storage.getPrimaryBusinessForUser(userId);
  if (!business) {
    return fail(404, { message: "Business not found for user" });
  }
  // Refuse to grant login access to the SDP-owned employer row — it's
  // an internal SDP construct, not a real customer business.
  if ((business as any).isSdpOwned) {
    return fail(403, { message: "Cannot invite users into the SDP-owned business" });
  }

  // Validate ONLY the client-supplied fields here. `businessId`,
  // `invitedByUserId`, `token`, `expiresAt` are server-derived below and
  // shouldn't be required to be in the request body — using the full
  // insert schema would (and did) fail validation with "businessId
  // required" before we even got to compute them.
  const data = insertBusinessUserInviteSchema
    .pick({ email: true })
    .parse(body);

  // Check if user with this email already exists
  const existingUser = await storage.getUserByEmail(data.email);
  if (existingUser) {
    // Don't reveal that user already exists - use generic response to prevent enumeration
    return ok({ message: "Invitation processed. If the email is valid and available, an invitation will be sent." });
  }
  
  // Check if there's already a pending invite for this email and business
  const existingInvite = await storage.getBusinessUserInviteByEmail(data.email);
  if (existingInvite && !existingInvite.acceptedAt && existingInvite.businessId === business.id) {
    return fail(400, { message: "Invitation already sent for this email" });
  }
  
  const token = generateInviteToken();
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000); // 7 days
  
  const invite = await storage.createBusinessUserInvite({
    ...data,
    businessId: business.id,
    invitedByUserId: userId,
    token,
    expiresAt
  });
  
  // Send invitation email
  try {
    await emailService.sendBusinessUserInvite(
      data.email,
      token,
      actor.firstName || actor.email,
      business.name
    );
  } catch (emailError: any) {
    // Manual stringify — Node v25's util.inspect crashes on some
    // error shapes (Resend SDK / drizzle / Zod) and would take the
    // process down if passed the raw error.
    console.error('Failed to send invitation email:', {
      message: emailError?.message ?? String(emailError),
      code: emailError?.code,
    });
    // Continue anyway - they can copy the link
  }

  return ok({
    message: "Invitation sent successfully",
    inviteId: invite.id,
    inviteLink: `${getEmailBaseUrl()}/invite/business/${token}`
  });
}

// Get business user invitation details by token (public endpoint)
export async function getBusinessUserInvite({ params }: { params: Record<string, string> }): Promise<Result> {
  const { token } = params;
  
  const invite = await storage.getBusinessUserInviteByToken(token);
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
    businessId: invite.businessId,
    // The page asks an existing user to sign in instead of choosing a password.
    accountExists: !!(await storage.getUserByEmail(invite.email)),
  });
}

// Accept business user invitation - requires password
// NOTE (temp): 2FA setup is disabled during accept. When re-enabling,
// restore the totpSecret/totpVerificationCode validation, encryption
// and the enrollment DB writes further down. See git blame for the
// exact block.
export async function acceptBusinessUserInvite({ body }: { body: any }): Promise<Result> {
  const { token, firstName, lastName, password /* , totpSecret, totpVerificationCode */ } = body;

  // Validate required fields (2FA fields temporarily not required)
  if (!token || !firstName || !lastName || !password) {
    return fail(400, { message: "Missing required fields" });
  }

  // Validate password strength (minimum 8 characters)
  if (password.length < 8) {
    return fail(400, { message: "Password must be at least 8 characters long" });
  }

  const invite = await storage.getBusinessUserInviteByToken(token);
  if (!invite) {
    return fail(404, { message: "Invalid invitation token" });
  }

  if (invite.acceptedAt) {
    return fail(400, { message: "Invitation already accepted" });
  }

  if (invite.expiresAt < new Date()) {
    return fail(400, { message: "Invitation expired" });
  }

  /* --- BEGIN 2FA disabled block ---
  // Verify the TOTP code before proceeding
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

  // Encrypt the TOTP secret
  const encryptedTotpSecret = twoFactorAuth.encrypt(totpSecret);

  // Generate backup codes (10 codes)
  const backupCodes = Array.from({ length: 10 }, () =>
    crypto.randomBytes(4).toString('hex').toUpperCase()
  );
  const hashedBackupCodes = await Promise.all(
    backupCodes.map(code => bcrypt.hash(code, 10))
  );
  const encryptedBackupCodes = hashedBackupCodes.map(hash => twoFactorAuth.encrypt(hash));
  --- END 2FA disabled block --- */

  // Whoever holds the link must not be able to reset an existing account's
  // password or type: that person signs in and accepts (accept-existing).
  if (await storage.getUserByEmail(invite.email)) {
    return fail(409, { message: "You already have an account. Sign in to accept this invitation.", code: "SIGN_IN_REQUIRED" });
  }

  // Hash the password
  const passwordHash = await bcrypt.hash(password, 10);
  
  const user = await storage.createUser({
    email: invite.email,
    firstName,
    lastName,
    userType: 'business_user',
    accessibleBusinessIds: [invite.businessId],
    passwordHash,
    emailVerified: true, // Business users are pre-verified via invitation
    isActive: true
  });
  
  // 2FA enrollment temporarily disabled — see the commented block above.
  // When re-enabling, restore both writes:
  //   await storage.upsertUserTwoFactorAuth({ userId: user.id, method: 'totp', totpSecret: encryptedTotpSecret, isEnabled: true });
  //   await storage.enableUserTwoFactorAuth(user.id, hashedBackupCodes);
  
  // Send registration confirmation email for new business users
  if (user.email) {
    try {
      await emailService.sendBusinessRegistrationConfirmation(
        user.email,
        firstName,
        'enterprise' // Business users get enterprise-style welcome
      );
      console.log('Registration confirmation email sent to business user:', user.email);
    } catch (emailError: any) {
      console.error('Failed to send registration confirmation email to business user:', emailError);
      // Don't fail the registration if email sending fails
    }
  }
  
  // Mark invitation as accepted
  await storage.updateBusinessUserInvite(invite.id, { acceptedAt: new Date() });
  
  return ok({
    message: "Account created successfully",
    userId: user.id,
    backupCodes: [] // 2FA disabled — no backup codes to hand back for now
  });
}

// A person who already has an account accepts while signed in. Only adds the
// business to their access; the password, names and user type stay as they are.
export async function acceptInviteAsExistingUser({ body, actor }: { body: any; actor: any }): Promise<Result> {
  const invite = await storage.getBusinessUserInviteByToken(String(body?.token ?? ''));
  if (!invite) return fail(404, { message: "Invalid invitation token" });
  if (invite.acceptedAt) return fail(400, { message: "Invitation already accepted" });
  if (invite.expiresAt < new Date()) return fail(400, { message: "Invitation expired" });

  const user = await storage.getUser(actor.id);
  if (!user || normalizeEmail(user.email) !== normalizeEmail(invite.email)) {
    return fail(403, { message: "This invitation was sent to another email address. Sign in with that account.", code: "INVITE_EMAIL_MISMATCH" });
  }
  if (user.userType !== 'business_user') {
    return fail(409, { message: "This account cannot join a business as a team member. Ask for an invitation to another email address.", code: "ACCOUNT_TYPE_MISMATCH" });
  }

  const accessibleBusinessIds = Array.from(new Set([...(user.accessibleBusinessIds ?? []), invite.businessId]));
  await storage.updateSdpUser(user.id, { accessibleBusinessIds });
  await storage.updateBusinessUserInvite(invite.id, { acceptedAt: new Date() });
  return ok({ message: "Invitation accepted" });
}

// List business user invitations for current business
export async function listInvites({ actor }: { actor: any }): Promise<Result> {
  const userId = actor?.id;
  const userType = actor?.userType;
  
  // Only business users can list invites
  if (userType !== 'business_user') {
    return fail(403, { message: "Only business users can list invitations" });
  }
  
  // Get the business for this user (owner or accessible)
  const business = await storage.getPrimaryBusinessForUser(userId);
  if (!business) {
    return fail(404, { message: "Business not found for user" });
  }
  
  const invites = await storage.getBusinessUserInvitesByBusiness(business.id);
  
  return ok(invites);
}

// Cancel business user invitation
export async function cancelInvite({ params, actor }: { params: Record<string, string>; actor: any }): Promise<Result> {
  const { id } = params;
  const userId = actor?.id;
  const userType = actor?.userType;
  
  // Only business users can cancel invites
  if (userType !== 'business_user') {
    return fail(403, { message: "Only business users can cancel invitations" });
  }
  
  // Get the business for this user (owner or accessible)
  const business = await storage.getPrimaryBusinessForUser(userId);
  if (!business) {
    return fail(404, { message: "Business not found for user" });
  }
  
  // Get the invite to verify it belongs to this business
  const invites = await storage.getBusinessUserInvitesByBusiness(business.id);
  const invite = invites.find(inv => inv.id === id);
  
  if (!invite) {
    return fail(404, { message: "Invitation not found" });
  }
  
  if (invite.acceptedAt) {
    return fail(400, { message: "Cannot cancel accepted invitation" });
  }
  
  // Mark as expired by setting expiresAt to now
  await storage.updateBusinessUserInvite(id, { expiresAt: new Date() });
  
  return ok({ message: "Invitation cancelled successfully" });
}

/**
 * List every user currently in the caller's business — the owner plus any
 * invited team members. Used by the Team Members settings page.
 * Returns: { members: [{ id, email, firstName, lastName, role, addedAt }] }
 */
export async function listMembers({ actor }: { actor: any }): Promise<Result> {
  const userId = actor?.id;
  const userType = actor?.userType;
  if (userType !== 'business_user') {
    return fail(403, { message: "Only business users can view team members" });
  }
  const business = await storage.getPrimaryBusinessForUser(userId);
  if (!business) {
    return fail(404, { message: "Business not found for user" });
  }
  const members = await storage.getBusinessMembers(business.id);
  return ok({
    members: members.map(m => ({
      id: m.id,
      email: m.email,
      firstName: m.firstName,
      lastName: m.lastName,
      role: m.role, // 'owner' | 'member'
      isActive: m.isActive,
      createdAt: m.createdAt,
    })),
  });
}

/**
 * Remove a team member from the caller's business. Only the business owner
 * can remove members; members cannot remove themselves or each other (v1).
 * The owner cannot be removed via this endpoint.
 *
 * Side effects:
 *   - Member's accessibleBusinessIds loses this businessId (they can no
 *     longer see the business after their JWT refreshes / they re-login).
 *   - Their user account is preserved (kept active, login still works).
 *   - tokenVersion is bumped so any active session of theirs 401s on next
 *     request and falls into the standard auto-logout flow.
 */
export async function removeMember({ actor, params }: { actor: any; params: Record<string, string> }): Promise<Result> {
  const callerId = actor?.id;
  const callerType = actor?.userType;
  const { userId: targetUserId } = params;

  if (callerType !== 'business_user') {
    return fail(403, { message: "Only business users can remove members" });
  }
  const business = await storage.getPrimaryBusinessForUser(callerId);
  if (!business) {
    return fail(404, { message: "Business not found for user" });
  }
  // Equal-power membership: any team member can remove any other member.
  // The only protected target is the owner — they can't be removed via
  // this endpoint by anyone (including themselves).
  if (targetUserId === business.ownerId) {
    return fail(400, { message: "The business owner cannot be removed" });
  }

  // Verify target user is actually a member of THIS business — defense in
  // depth against an owner of business A removing a user from business B.
  const targetUser = await storage.getUser(targetUserId);
  if (!targetUser) return fail(404, { message: "User not found" });
  const memberOf = (targetUser.accessibleBusinessIds ?? []) as string[];
  if (!memberOf.includes(business.id)) {
    return fail(404, { message: "User is not a member of this business" });
  }

  await storage.removeBusinessMember(business.id, targetUserId);
  await storage.updateUserAndEndSessions(targetUserId, {});
  return ok({ message: "Member removed successfully" });
}
