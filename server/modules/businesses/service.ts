/** Customer businesses and their host clients. */
import bcrypt from "bcrypt";
import crypto from "crypto";
import { insertBusinessSchema } from "@shared/schema";
import { logError } from "../../lib/logger";
import { emailService } from "../../emailService";
import { filterBusinessesForSdp, isSdpAdmin, sdpCanAccessAny } from "../../lib/agentScope";
import { pick } from "../../lib/fields";
import { fail, ok, type Result } from "../../lib/result";
import { storage } from "../../storage";

// Contract signing endpoints
// Business routes
export async function createBusiness({ actor, body }: { actor: any; body: any }): Promise<Result> {
  const userId = actor?.id;
  // A business user sets up its first business. Everything but the name and
  // countries is decided here (never isSdpOwned, isRegistered or parentBusinessId).
  if (actor?.userType !== 'business_user' && !isSdpAdmin(actor)) {
    return fail(403, { message: "Access denied" });
  }
  if (actor.userType === 'business_user' && await storage.getPrimaryBusinessForUser(userId)) {
    return fail(409, { message: "Your account already has a business." });
  }
  const data = insertBusinessSchema.parse({
    ...pick(body, ['name', 'accessibleCountries', 'contactEmail', 'contactName', 'address']),
    ownerId: userId,
  });

  const business = await storage.createBusiness(data);
  return ok(business);
}

export async function listBusinesses({ actor, query }: { actor: any; query: any }): Promise<Result> {
  const userType = actor?.userType;
  const userId = actor?.id;
  // The SDP-owned "employer of record" row is filtered out by default —
  // it's not a customer business and shouldn't show up in on-behalf
  // pickers, contract wizard business selects, or the &Business
  // mention popover. Admin-only management surfaces that legitimately
  // need it can opt in with ?includeSdp=true.
  const includeSdp = query?.includeSdp === 'true';

  // SDP internal users can fetch all businesses, business users can fetch their own
  if (userType === 'sdp_internal') {
    const allBusinesses = await storage.getBusinesses();

    // Agents: assigned businesses and their host clients only.
    let accessibleBusinesses = filterBusinessesForSdp(actor, allBusinesses);

    if (!includeSdp) {
      accessibleBusinesses = accessibleBusinesses.filter(b => !(b as any).isSdpOwned);
    }

    return ok(accessibleBusinesses);
  } else if (userType === 'business_user') {
    // Business users can only fetch their own businesses
    const userBusinesses = await storage.getBusinessesForUser(userId);
    const filtered = includeSdp
      ? userBusinesses
      : userBusinesses.filter(b => !(b as any).isSdpOwned);
    return ok(filtered);
  } else {
    return fail(403, { message: "Access denied" });
  }
}

export async function listHostClients({ actor }: { actor: any }): Promise<Result> {
  const userType = actor?.userType;
  const userId = actor?.id;

  if (userType === 'sdp_internal') {
    const allBusinesses = await storage.getBusinesses();
    const hostClients = allBusinesses.filter((b: any) => !b.isRegistered);
    const accessible = filterBusinessesForSdp(actor, hostClients);
    return ok(accessible);
  } else if (userType === 'business_user') {
    const primaryBusiness = await storage.getPrimaryBusinessForUser(userId);
    if (!primaryBusiness) {
      return ok([]);
    }
    const hostClients = await storage.getHostClientsForBusiness(primaryBusiness.id);
    return ok(hostClients);
  } else {
    return fail(403, { message: "Access denied" });
  }
}

export async function createHostClient({ actor, body }: { actor: any; body: any }): Promise<Result> {
  const userId = actor?.id;
  const userType = actor?.userType;
  const { name, contactEmail, contactName, address, parentBusinessId } = body;
  // The "Send login details to this host client" checkbox. Anything but `true` means no
  // login and no email; the contact email is still stored for approval emails.
  const sendLogin = body?.sendLogin === true;

  if (!name || !name.trim()) {
    return fail(400, { message: "Host client name is required" });
  }

  let parentId = parentBusinessId;

  if (userType === 'business_user') {
    const primaryBusiness = await storage.getPrimaryBusinessForUser(userId);
    if (!primaryBusiness) {
      return fail(400, { message: "No business found for user" });
    }
    parentId = primaryBusiness.id;
  } else if (userType === 'sdp_internal') {
    if (!parentBusinessId) {
      return fail(400, { message: "parentBusinessId is required for SDP users" });
    }
    const parentBusiness = await storage.getBusinessById(parentBusinessId);
    if (!parentBusiness) {
      return fail(404, { message: "Parent business not found" });
    }
    if (!sdpCanAccessAny(actor, parentBusinessId)) {
      return fail(403, { message: "You do not have access to this business" });
    }
  } else {
    return fail(403, { message: "Access denied" });
  }

  const hostClient = await storage.createHostClient({
    name: name.trim(),
    contactEmail: contactEmail?.trim() || undefined,
    contactName: contactName?.trim() || undefined,
    address: address?.trim() || undefined,
    parentBusinessId: parentId,
    ownerId: userId,
  });

  // Only when asked to: provision a login for the contact email and email the credentials.
  // Failures here must not roll back the host client creation.
  let loginCreated = false;
  let loginEmailSent = false;
  if (sendLogin && contactEmail?.trim()) {
    try {
      const cleanedEmail = contactEmail.trim().toLowerCase();
      const existing = await storage.getUserByEmail(cleanedEmail);
      if (!existing) {
        const tempPassword = crypto.randomBytes(8).toString('base64').replace(/[+/=]/g, '').slice(0, 12);
        const passwordHash = await bcrypt.hash(tempPassword, 10);
        const nameParts = (contactName || '').trim().split(/\s+/);
        const firstName = nameParts[0] || hostClient.name;
        const lastName = nameParts.slice(1).join(' ') || '';
        const newUser = await storage.createUser({
          email: cleanedEmail,
          firstName,
          lastName,
          userType: 'business_user',
          accessibleBusinessIds: [hostClient.id],
          passwordHash,
          emailVerified: true,
          isActive: true,
        } as any);
        // Make the new user the owner so getBusinessByOwnerId resolves on login
        try {
          await storage.updateBusiness(hostClient.id, { ownerId: newUser.id } as any);
        } catch (ownerErr: any) {
          logError('Could not update host client ownerId to new user', ownerErr);
        }
        loginCreated = true;
        loginEmailSent = await emailService.sendHostClientCredentialsEmail(cleanedEmail, firstName, hostClient.name, tempPassword);
      }
    } catch (loginErr: any) {
      logError('Host client login provisioning failed (host client still created)', loginErr);
    }
  }

  return ok({ ...hostClient, loginCreated, loginEmailSent }, 201);
}

export async function getMyBusiness({ actor }: { actor: any }): Promise<Result> {
  const userId = actor?.id;
  const business = await storage.getPrimaryBusinessForUser(userId);
  
  if (!business) {
    return fail(404, { message: "Business not found" });
  }
  
  return ok(business);
}
