/** A contractor invites a business, and the business approves the worker. */
import type { Response } from "express";
import { createBusinessInvitationInputSchema } from "@shared/schema";
import {
  emailService,
  getBusinessInvitationTemplate,
  getEmailBaseUrl,
  getWorkerApprovalRequestTemplate,
} from "../../emailService";
import { generateInviteToken } from "../../lib/inviteTokens";
import { storage } from "../../storage";

// ===== BUSINESS INVITATIONS (Contractor-initiated) =====

// Create business invitation - workers invite businesses to register
export async function createBusinessInvitation(req: any, res: Response) {
  try {
    const userId = req.user?.id;
    const userType = req.user?.userType;
    
    // Only workers can send business invitations
    if (userType !== 'worker') {
      return res.status(403).json({ message: "Only workers can invite businesses" });
    }
    
    // Get the worker profile - check if user exists in database first
    let worker = await storage.getWorkerByUserId(userId);
    if (!worker) {
      // Check if user exists in the users table before creating worker profile
      const dbUser = await storage.getUser(userId);
      if (!dbUser) {
        // For test users that don't exist in database, create user record first
        const user = req.user;
        await storage.upsertUser({
          id: userId,
          email: user.email || `${userId}@example.com`,
          firstName: user.firstName || user.name?.split(' ')[0] || 'Worker',
          lastName: user.lastName || user.name?.split(' ').slice(1).join(' ') || '',
          profileImageUrl: null,
        });
      }
      
      // Now create worker profile
      const user = req.user;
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
    
    const data = createBusinessInvitationInputSchema.parse(req.body);
    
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
    
    res.json({ 
      message: "Business invitation sent successfully",
      invitationId: invitation.id,
      invitationLink: `${getEmailBaseUrl()}/invite/business/${token}`
    });
  } catch (error: any) {
    console.error("Error creating business invitation:", error);
    res.status(400).json({ message: "Failed to create business invitation" });
  }
}

// Get business invitations for current worker
export async function listBusinessInvitations(req: any, res: Response) {
  try {
    const userId = req.user?.id;
    const userType = req.user?.userType;
    
    if (userType !== 'worker') {
      return res.status(403).json({ message: "Only workers can view their business invitations" });
    }
    
    const worker = await storage.getWorkerByUserId(userId);
    if (!worker) {
      // Return empty array if worker profile not found (instead of 404)
      // This allows all workers to access the feature even if they haven't completed onboarding
      res.json([]);
      return;
    }
    
    const invitations = await storage.getBusinessInvitationsByContractor(worker.id);
    res.json(invitations);
  } catch (error: any) {
    console.error("Error fetching business invitations:", error);
    res.status(500).json({ message: "Failed to fetch business invitations" });
  }
}

// Get business invitation details by token (public endpoint)
export async function getBusinessInvitation(req: any, res: Response) {
  try {
    const { token } = req.params;
    
    const invitation = await storage.getBusinessInvitationByToken(token);
    if (!invitation) {
      return res.status(404).json({ message: "Invalid or expired invitation" });
    }
    
    if (invitation.expiresAt < new Date()) {
      return res.status(400).json({ message: "Invitation has expired" });
    }
    
    if (invitation.status !== 'sent') {
      return res.status(400).json({ message: "Invitation is no longer valid" });
    }
    
    // Return only safe invitation details (no sensitive data)
    res.json({
      businessName: invitation.businessName,
      contractorMessage: invitation.contractorMessage,
      expiresAt: invitation.expiresAt
    });
  } catch (error: any) {
    console.error("Error fetching business invitation:", error);
    res.status(500).json({ message: "Failed to fetch business invitation" });
  }
}

// Business registration through invitation (public endpoint)
export async function registerInvitedBusiness(req: any, res: Response) {
  try {
    const { token } = req.params;
    const { firstName, lastName, businessName, businessEmail } = req.body;
    
    if (!firstName || !lastName || !businessName || !businessEmail) {
      return res.status(400).json({ message: "Missing required fields" });
    }
    
    const invitation = await storage.getBusinessInvitationByToken(token);
    if (!invitation) {
      return res.status(404).json({ message: "Invalid or expired invitation" });
    }
    
    if (invitation.expiresAt < new Date()) {
      return res.status(400).json({ message: "Invitation has expired" });
    }
    
    if (invitation.status !== 'sent') {
      return res.status(400).json({ message: "Invitation is no longer valid" });
    }
    
    // SECURITY: Strict email validation - businessEmail must match invitation.businessEmail
    if (businessEmail.toLowerCase() !== invitation.businessEmail.toLowerCase()) {
      return res.status(400).json({ message: "Email address must match the invitation recipient" });
    }
    
    // IDEMPOTENCY: Prevent duplicate registrations
    if ((invitation.status as string) === 'registered' && invitation.registeredBusinessId) {
      return res.status(400).json({ message: "This invitation has already been processed" });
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
    
    res.json({
      message: "Registration successful! The contractor will be notified to approve working with your business.",
      businessId: business.id,
      userId: user.id
    });
  } catch (error: any) {
    console.error("Error processing business registration:", error);
    res.status(400).json({ message: "Failed to process registration" });
  }
}

// Worker approval endpoint - SECURITY: Changed to POST to prevent CSRF attacks
export async function decideWorkerApproval(req: any, res: Response) {
  try {
    const { token } = req.params;
    const { action } = req.body; // 'approve' or 'reject' - moved from query to body for CSRF protection
    
    const approval = await storage.getWorkerApprovalByToken(token);
    if (!approval) {
      return res.status(404).json({ message: "Invalid or expired approval link" });
    }
    
    if (approval.expiresAt < new Date()) {
      return res.status(400).json({ message: "Approval link has expired" });
    }
    
    if (approval.status !== 'pending') {
      return res.status(400).json({ message: "This approval has already been processed" });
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
      
      res.json({ 
        message: "Approval successful! You can now work with this business through SDP Global Pay.",
        status: 'approved'
      });
    } else if (action === 'reject') {
      // Reject the association
      await storage.updateWorkerApproval(approval.id, {
        status: 'rejected',
        rejectedAt: new Date()
      });
      
      res.json({ 
        message: "You have declined to work with this business.",
        status: 'rejected'
      });
    } else {
      return res.status(400).json({ message: "Invalid action. Use 'approve' or 'reject'" });
    }
  } catch (error: any) {
    console.error("Error processing worker approval:", error);
    res.status(500).json({ message: "Failed to process approval" });
  }
}
