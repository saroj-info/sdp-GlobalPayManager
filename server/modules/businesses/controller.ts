/** Customer businesses and their host clients. */
import type { Response } from "express";
import bcrypt from "bcrypt";
import crypto from "crypto";
import { insertBusinessSchema } from "@shared/schema";
import { emailService } from "../../emailService";
import { filterBusinessesForSdp, isSdpAdmin, sdpCanAccessAny } from "../../lib/agentScope";
import { pick } from "../../lib/fields";
import { storage } from "../../storage";

// Contract signing endpoints
// Business routes
export async function createBusiness(req: any, res: Response) {
  try {
    const userId = req.user?.id;
    // A business user sets up its first business. Everything but the name and
    // countries is decided here (never isSdpOwned, isRegistered or parentBusinessId).
    if (req.user?.userType !== 'business_user' && !isSdpAdmin(req.user)) {
      return res.status(403).json({ message: "Access denied" });
    }
    if (req.user.userType === 'business_user' && await storage.getPrimaryBusinessForUser(userId)) {
      return res.status(409).json({ message: "Your account already has a business." });
    }
    const data = insertBusinessSchema.parse({
      ...pick(req.body, ['name', 'accessibleCountries', 'contactEmail', 'contactName', 'address']),
      ownerId: userId,
    });

    const business = await storage.createBusiness(data);
    res.json(business);
  } catch (error: any) {
    console.error("Error creating business:", error);
    res.status(400).json({ message: "Failed to create business" });
  }
}

export async function listBusinesses(req: any, res: Response) {
  try {
    const userType = req.user?.userType;
    const userId = req.user?.id;
    // The SDP-owned "employer of record" row is filtered out by default —
    // it's not a customer business and shouldn't show up in on-behalf
    // pickers, contract wizard business selects, or the &Business
    // mention popover. Admin-only management surfaces that legitimately
    // need it can opt in with ?includeSdp=true.
    const includeSdp = req.query?.includeSdp === 'true';

    // SDP internal users can fetch all businesses, business users can fetch their own
    if (userType === 'sdp_internal') {
      const allBusinesses = await storage.getBusinesses();

      // Agents: assigned businesses and their host clients only.
      let accessibleBusinesses = filterBusinessesForSdp(req.user, allBusinesses);

      if (!includeSdp) {
        accessibleBusinesses = accessibleBusinesses.filter(b => !(b as any).isSdpOwned);
      }

      return res.json(accessibleBusinesses);
    } else if (userType === 'business_user') {
      // Business users can only fetch their own businesses
      const userBusinesses = await storage.getBusinessesForUser(userId);
      const filtered = includeSdp
        ? userBusinesses
        : userBusinesses.filter(b => !(b as any).isSdpOwned);
      return res.json(filtered);
    } else {
      return res.status(403).json({ message: "Access denied" });
    }
  } catch (error: any) {
    console.error("Error fetching businesses:", error);
    res.status(500).json({ message: "Failed to fetch businesses" });
  }
}

export async function listHostClients(req: any, res: Response) {
  try {
    const userType = req.user?.userType;
    const userId = req.user?.id;

    if (userType === 'sdp_internal') {
      const allBusinesses = await storage.getBusinesses();
      const hostClients = allBusinesses.filter((b: any) => !b.isRegistered);
      const accessible = filterBusinessesForSdp(req.user, hostClients);
      return res.json(accessible);
    } else if (userType === 'business_user') {
      const primaryBusiness = await storage.getPrimaryBusinessForUser(userId);
      if (!primaryBusiness) {
        return res.json([]);
      }
      const hostClients = await storage.getHostClientsForBusiness(primaryBusiness.id);
      return res.json(hostClients);
    } else {
      return res.status(403).json({ message: "Access denied" });
    }
  } catch (error: any) {
    console.error("Error fetching host clients:", error);
    res.status(500).json({ message: "Failed to fetch host clients" });
  }
}

export async function createHostClient(req: any, res: Response) {
  try {
    const userId = req.user?.id;
    const userType = req.user?.userType;
    const { name, contactEmail, contactName, address, parentBusinessId } = req.body;
    // The "Send login details to this host client" checkbox. Anything but `true` means no
    // login and no email; the contact email is still stored for approval emails.
    const sendLogin = req.body?.sendLogin === true;

    if (!name || !name.trim()) {
      return res.status(400).json({ message: "Host client name is required" });
    }

    let parentId = parentBusinessId;

    if (userType === 'business_user') {
      const primaryBusiness = await storage.getPrimaryBusinessForUser(userId);
      if (!primaryBusiness) {
        return res.status(400).json({ message: "No business found for user" });
      }
      parentId = primaryBusiness.id;
    } else if (userType === 'sdp_internal') {
      if (!parentBusinessId) {
        return res.status(400).json({ message: "parentBusinessId is required for SDP users" });
      }
      const parentBusiness = await storage.getBusinessById(parentBusinessId);
      if (!parentBusiness) {
        return res.status(404).json({ message: "Parent business not found" });
      }
      if (!sdpCanAccessAny(req.user, parentBusinessId)) {
        return res.status(403).json({ message: "You do not have access to this business" });
      }
    } else {
      return res.status(403).json({ message: "Access denied" });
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
            console.warn('Could not update host client ownerId to new user:', ownerErr);
          }
          loginCreated = true;
          loginEmailSent = await emailService.sendHostClientCredentialsEmail(cleanedEmail, firstName, hostClient.name, tempPassword);
        }
      } catch (loginErr: any) {
        console.error('Host client login provisioning failed (host client still created):', loginErr);
      }
    }

    res.status(201).json({ ...hostClient, loginCreated, loginEmailSent });
  } catch (error: any) {
    console.error("Error creating host client:", error);
    res.status(500).json({ message: "Failed to create host client" });
  }
}

export async function getMyBusiness(req: any, res: Response) {
  try {
    const userId = req.user?.id;
    const business = await storage.getPrimaryBusinessForUser(userId);
    
    if (!business) {
      return res.status(404).json({ message: "Business not found" });
    }
    
    res.json(business);
  } catch (error: any) {
    console.error("Error fetching business:", error);
    res.status(500).json({ message: "Failed to fetch business" });
  }
}
