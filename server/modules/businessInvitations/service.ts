/** A contractor invites a business, and the business approves the worker. */
import { createBusinessInvitationInputSchema } from "@shared/schema";
import {
  emailService,
  getBusinessInvitationTemplate,
  getEmailBaseUrl,
  getWorkerApprovalRequestTemplate,
} from "../../emailService";
import { generateInviteToken } from "../../lib/inviteTokens";
import { fail, ok, type Result } from "../../lib/result";
import { storage } from "../../storage";

// ===== BUSINESS INVITATIONS (Contractor-initiated) =====

// Create business invitation - workers invite businesses to register
export async function createBusinessInvitation({ actor, body }: { actor: any; body: any }): Promise<Result> {
  const userId = actor?.id;
  const userType = actor?.userType;
  
  // Only workers can send business invitations
  if (userType !== 'worker') {
    return fail(403, { message: "Only workers can invite businesses" });
  }
  
  // Get the worker profile - check if user exists in database first
  let worker = await storage.getWorkerByUserId(userId);
  if (!worker) {
    // Check if user exists in the users table before creating worker profile
    const dbUser = await storage.getUser(userId);
    if (!dbUser) {
      // For test users that don't exist in database, create user record first
      const user = actor;
      await storage.upsertUser({
        id: userId,
        email: user.email || `${userId}@example.com`,
        firstName: user.firstName || user.name?.split(' ')[0] || 'Worker',
        lastName: user.lastName || user.name?.split(' ').slice(1).join(' ') || '',
        profileImageUrl: null,
      });
    }
    
    // Now create worker profile
    const user = actor;
    worker = await storage.createWorker({
      userId: userId,
      firstName: user.firstName || user.name?.split(' ')[0] || 'Worker',
      lastName: user.lastName || user.name?.split(' ').slice(1).join(' ') || '',
      email: user.email || `${userId}@example.com`,
      phoneNumber: '',
      workerType: 'contractor', // Default for invitation feature
      countryId: null,
      businessId: null,
      personalDetailsCompleted: false,
      businessDetailsCompleted: false,
      bankDetailsCompleted: false,
      onboardingCompleted: false
    });
  }
  
  const data = createBusinessInvitationInputSchema.parse(body);
  
  // Generate unique token and set expiration
  const token = generateInviteToken();
  const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000); // 30 days
  
  const invitation = await storage.createBusinessInvitation({
    ...data,
    contractorId: worker.id,
    token,
    expiresAt
  });
  
  // Send business invitation email
  try {
    await emailService.sendEmail({
      to: data.businessEmail,
      ...getBusinessInvitationTemplate(
        `${worker.firstName} ${worker.lastName}`,
        data.businessName,
        data.contractorMessage ?? null,
        token
      )
    });
    console.log('Business invitation email sent to:', data.businessEmail);
  } catch (emailError: any) {
    console.error('Failed to send business invitation email:', emailError);
    // Continue anyway - they can share the link manually
  }
  
  return ok({ 
    message: "Business invitation sent successfully",
    invitationId: invitation.id,
    invitationLink: `${getEmailBaseUrl()}/invite/business/${token}`
  });
}

// Get business invitations for current worker
export async function listBusinessInvitations({ actor }: { actor: any }): Promise<Result> {
  const userId = actor?.id;
  const userType = actor?.userType;
  
  if (userType !== 'worker') {
    return fail(403, { message: "Only workers can view their business invitations" });
  }
  
  const worker = await storage.getWorkerByUserId(userId);
  if (!worker) {
    // Return empty array if worker profile not found (instead of 404)
    // This allows all workers to access the feature even if they haven't completed onboarding
    return ok([]);
  }
  
  const invitations = await storage.getBusinessInvitationsByContractor(worker.id);
  return ok(invitations);
}

// Get business invitation details by token (public endpoint)
export async function getBusinessInvitation({ params }: { params: Record<string, string> }): Promise<Result> {
  const { token } = params;
  
  const invitation = await storage.getBusinessInvitationByToken(token);
  if (!invitation) {
    return fail(404, { message: "Invalid or expired invitation" });
  }
  
  if (invitation.expiresAt < new Date()) {
    return fail(400, { message: "Invitation has expired" });
  }
  
  if (invitation.status !== 'sent') {
    return fail(400, { message: "Invitation is no longer valid" });
  }
  
  // Return only safe invitation details (no sensitive data)
  return ok({
    businessName: invitation.businessName,
    contractorMessage: invitation.contractorMessage,
    expiresAt: invitation.expiresAt
  });
}

// Business registration through invitation (public endpoint)
export async function registerInvitedBusiness({ params, body }: { params: Record<string, string>; body: any }): Promise<Result> {
  const { token } = params;
  const { firstName, lastName, businessName, businessEmail } = body;
  
  if (!firstName || !lastName || !businessName || !businessEmail) {
    return fail(400, { message: "Missing required fields" });
  }
  
  const invitation = await storage.getBusinessInvitationByToken(token);
  if (!invitation) {
    return fail(404, { message: "Invalid or expired invitation" });
  }
  
  if (invitation.expiresAt < new Date()) {
    return fail(400, { message: "Invitation has expired" });
  }
  
  if (invitation.status !== 'sent') {
    return fail(400, { message: "Invitation is no longer valid" });
  }
  
  // SECURITY: Strict email validation - businessEmail must match invitation.businessEmail
  if (businessEmail.toLowerCase() !== invitation.businessEmail.toLowerCase()) {
    return fail(400, { message: "Email address must match the invitation recipient" });
  }
  
  // IDEMPOTENCY: Prevent duplicate registrations
  if ((invitation.status as string) === 'registered' && invitation.registeredBusinessId) {
    return fail(400, { message: "This invitation has already been processed" });
  }
  
  // Check if user already exists with this email
  let user = await storage.getUserByEmail(businessEmail);
  let business;
  
  if (user) {
    // Existing user - check if they already have a business
    business = await storage.getPrimaryBusinessForUser(user.id);
    if (!business) {
      // Create business for existing user
      business = await storage.createBusiness({
        name: businessName,
        ownerId: user.id
      });
    }
  } else {
    // Create new user
    user = await storage.upsertUser({
      email: businessEmail,
      firstName,
      lastName,
      userType: 'business_user'
    });
    
    // Create business for new user
    business = await storage.createBusiness({
      name: businessName,
      ownerId: user.id
    });
    
    // Send registration confirmation email for new business users
    try {
      await emailService.sendBusinessRegistrationConfirmation(
        businessEmail,
        firstName,
        'enterprise'
      );
      console.log('Registration confirmation email sent to business:', businessEmail);
    } catch (emailError: any) {
      console.error('Failed to send registration confirmation email:', emailError);
    }
  }
  
  // Update invitation status
  await storage.updateBusinessInvitation(invitation.id, {
    status: 'registered',
    registeredBusinessId: business.id,
    registeredAt: new Date()
  });
  
  // Create worker approval token for the contractor
  const approvalToken = generateInviteToken();
  const approvalExpiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000); // 7 days
  
  const workerApproval = await storage.createWorkerApproval({
    workerId: invitation.contractorId,
    businessId: business.id,
    businessInvitationId: invitation.id,
    token: approvalToken,
    expiresAt: approvalExpiresAt
  });
  
  // Send worker approval request email to contractor
  try {
    const contractor = await storage.getWorkerById(invitation.contractorId);
    if (contractor && contractor.email) {
      await emailService.sendEmail({
        to: contractor.email,
        ...getWorkerApprovalRequestTemplate(
          `${contractor.firstName} ${contractor.lastName}`,
          businessName,
          businessEmail,
          approvalToken
        )
      });
      console.log('Worker approval request email sent to contractor:', contractor.email);
    }
  } catch (emailError: any) {
    console.error('Failed to send worker approval request email:', emailError);
  }
  
  return ok({
    message: "Registration successful! The contractor will be notified to approve working with your business.",
    businessId: business.id,
    userId: user.id
  });
}

// Worker approval endpoint - SECURITY: Changed to POST to prevent CSRF attacks
export async function decideWorkerApproval({ params, body }: { params: Record<string, string>; body: any }): Promise<Result> {
  const { token } = params;
  const { action } = body; // 'approve' or 'reject' - moved from query to body for CSRF protection
  
  const approval = await storage.getWorkerApprovalByToken(token);
  if (!approval) {
    return fail(404, { message: "Invalid or expired approval link" });
  }
  
  if (approval.expiresAt < new Date()) {
    return fail(400, { message: "Approval link has expired" });
  }
  
  if (approval.status !== 'pending') {
    return fail(400, { message: "This approval has already been processed" });
  }
  
  if (action === 'approve') {
    // Approve the worker-business association
    await storage.updateWorkerApproval(approval.id, {
      status: 'approved',
      approvedAt: new Date()
    });
    
    // Create worker-business association
    await storage.createWorkerBusinessAssociation({
      workerId: approval.workerId,
      businessId: approval.businessId,
      status: 'active',
      addedViaInvitation: true,
      businessInvitationId: approval.businessInvitationId
    });
    
    return ok({ 
      message: "Approval successful! You can now work with this business through SDP Global Pay.",
      status: 'approved'
    });
  } else if (action === 'reject') {
    // Reject the association
    await storage.updateWorkerApproval(approval.id, {
      status: 'rejected',
      rejectedAt: new Date()
    });
    
    return ok({ 
      message: "You have declined to work with this business.",
      status: 'rejected'
    });
  } else {
    return fail(400, { message: "Invalid action. Use 'approve' or 'reject'" });
  }
}
