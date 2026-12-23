/** SDP, business team and contractor-to-business invitations. */
import { eq, isNull } from "drizzle-orm";
import {
  businessInvitations,
  businessUserInvites,
  sdpUserInvites,
  type BusinessInvitation,
  type InsertBusinessInvitation,
} from "@shared/schema";
import { db } from "../db";

// SDP User Invitations
export async function createSdpUserInvite(invite: any): Promise<any> {
  const [created] = await db.insert(sdpUserInvites).values(invite).returning();
  return created;
}

export async function getSdpUserInviteById(id: string): Promise<any> {
  const [invite] = await db.select().from(sdpUserInvites).where(eq(sdpUserInvites.id, id));
  return invite;
}

export async function getSdpUserInviteByEmail(email: string): Promise<any> {
  const [invite] = await db.select().from(sdpUserInvites).where(eq(sdpUserInvites.email, email));
  return invite;
}

export async function getSdpUserInviteByToken(token: string): Promise<any> {
  const [invite] = await db.select().from(sdpUserInvites).where(eq(sdpUserInvites.token, token));
  return invite;
}

export async function getPendingSdpUserInvites(): Promise<any[]> {
  const invites = await db.select().from(sdpUserInvites).where(isNull(sdpUserInvites.acceptedAt));
  return invites;
}

export async function updateSdpUserInvite(id: string, updates: any): Promise<any> {
  const [invite] = await db
    .update(sdpUserInvites)
    .set(updates)
    .where(eq(sdpUserInvites.id, id))
    .returning();
  return invite;
}

// Business User Invitation operations
export async function createBusinessUserInvite(invite: any): Promise<any> {
  const [created] = await db.insert(businessUserInvites).values(invite).returning();
  return created;
}

export async function getBusinessUserInviteByEmail(email: string): Promise<any> {
  const [invite] = await db.select().from(businessUserInvites).where(eq(businessUserInvites.email, email));
  return invite;
}

export async function getBusinessUserInviteByToken(token: string): Promise<any> {
  const [invite] = await db.select().from(businessUserInvites).where(eq(businessUserInvites.token, token));
  return invite;
}

export async function updateBusinessUserInvite(id: string, updates: any): Promise<any> {
  const [invite] = await db
    .update(businessUserInvites)
    .set(updates)
    .where(eq(businessUserInvites.id, id))
    .returning();
  return invite;
}

export async function getBusinessUserInvitesByBusiness(businessId: string): Promise<any[]> {
  const invites = await db
    .select()
    .from(businessUserInvites)
    .where(eq(businessUserInvites.businessId, businessId));
  return invites;
}

// Business Invitation operations (Contractor-initiated)
export async function createBusinessInvitation(invitation: InsertBusinessInvitation & { token: string; expiresAt: Date }): Promise<BusinessInvitation> {
  const [created] = await db.insert(businessInvitations).values(invitation).returning();
  return created;
}

export async function getBusinessInvitationByToken(token: string): Promise<BusinessInvitation | undefined> {
  const [invitation] = await db.select().from(businessInvitations).where(eq(businessInvitations.token, token));
  return invitation;
}

export async function getBusinessInvitationsByContractor(contractorId: string): Promise<BusinessInvitation[]> {
  const invitations = await db
    .select()
    .from(businessInvitations)
    .where(eq(businessInvitations.contractorId, contractorId));
  return invitations;
}

export async function updateBusinessInvitation(id: string, updates: Partial<BusinessInvitation>): Promise<BusinessInvitation> {
  const [updated] = await db
    .update(businessInvitations)
    .set({...updates, updatedAt: new Date()})
    .where(eq(businessInvitations.id, id))
    .returning();
  return updated;
}
