/** Sending, viewing, signing and recalling a contract. */
import type { Response } from "express";
import { withoutAcknowledgmentNote } from "@shared/contractLifecycle";
import { buildContractSummary } from "@shared/contractSummary";
import { emailService, getEmailBaseUrl } from "../../../emailService";
import { withoutClientBilling, withoutClientRate } from "../../../lib/access";
import { newToken } from "../../../lib/tokens";
import { storage } from "../../../storage";
import { businessEntitiesService } from "../../businessEntities";

// Get contract for signing (by token) - requires authentication
// Public — the signing token IS the authentication. No login required so the
// recipient can sign straight from the email link.
export async function getContractForSigning(req: any, res: Response) {
  try {
    const { token } = req.params;
    const contract: any = await storage.getContractBySigningToken(token);

    if (!contract) {
      return res.status(404).json({ message: "Contract not found or link expired" });
    }

    // Enrich response with worker, business, country, role, customer business, third-party
    // vendor, sdp entity, remuneration lines and rate lines (never what the client pays) so the signing
    // page can display the full picture.
    const [
      worker,
      business,
      roleTitle,
      country,
      customerBusiness,
      sdpEntity,
      thirdPartyBusiness,
      remunerationLinesData,
      rateLinesData,
    ] = await Promise.all([
      storage.getWorkerById(contract.workerId),
      storage.getBusinessById(contract.businessId),
      contract.roleTitleId ? storage.getRoleTitle(contract.roleTitleId) : Promise.resolve(null),
      contract.countryId ? storage.getCountryById(contract.countryId) : Promise.resolve(null),
      contract.customerBusinessId ? storage.getBusinessById(contract.customerBusinessId) : Promise.resolve(null),
      contract.sdpEntityId ? storage.getCountryById(contract.sdpEntityId) : Promise.resolve(null),
      contract.thirdPartyBusinessId ? storage.getThirdPartyBusinessById(contract.thirdPartyBusinessId) : Promise.resolve(null),
      storage.getRemunerationLinesByContractId(contract.id).catch(() => []),
      storage.getContractRateLines(contract.id).catch(() => []),
    ]);

    // The signing page is public (token only): keep the business's host
    // client confirmation note, reference and file off the wire.
    const {
      hostClientConfirmationNote: _hccNote,
      hostClientReference: _hccRef,
      hostClientConfirmationDocumentPath: _hccDoc,
      signingToken: _token,
      signingTokenExpiresAt: _tokenExpiry,
      signingIpAddress: _ip,
      signingLocation: _location,
      signingUserAgent: _ua,
      ...contractForSigning
    } = withoutClientBilling(withoutAcknowledgmentNote(contract)) as any;
    void _token; void _tokenExpiry; void _ip; void _location; void _ua;
    void _hccNote; void _hccRef; void _hccDoc;

    // Who employs the worker (SDP's entity or the business's own), name only.
    const employer = await businessEntitiesService.resolveContractEmployer(contract as any).catch(() => null);

    res.json({
      ...contractForSigning,
      employer: employer ? { kind: employer.kind, name: employer.name } : null,
      worker: worker ? {
        id: worker.id,
        firstName: worker.firstName,
        lastName: worker.lastName,
        email: worker.email,
        phoneNumber: (worker as any).phoneNumber || null,
      } : null,
      business: business ? { id: business.id, name: business.name } : null,
      roleTitle: roleTitle ? { id: roleTitle.id, title: roleTitle.title } : null,
      country: country ? { id: country.id, name: country.name, code: (country as any).code || null } : null,
      customerBusiness: customerBusiness ? {
        id: customerBusiness.id,
        name: customerBusiness.name,
        address: (customerBusiness as any).address || null,
        contactEmail: (customerBusiness as any).contactEmail || null,
        contactName: (customerBusiness as any).contactName || null,
      } : null,
      sdpEntity: sdpEntity ? { id: sdpEntity.id, name: sdpEntity.name, companyName: (sdpEntity as any).companyName || null } : null,
      thirdPartyBusiness: thirdPartyBusiness ? { id: (thirdPartyBusiness as any).id, name: (thirdPartyBusiness as any).name } : null,
      remunerationLines: remunerationLinesData,
      rateLines: rateLinesData.map(withoutClientRate),
    });
  } catch (error: any) {
    console.error("Error fetching contract for signing:", error);
    res.status(500).json({ message: "Failed to fetch contract" });
  }
}

// Record contract view - requires authentication
// Public — token in body authorizes the view. Required so the signing page
// works without a login. Token is verified against the contract id so a
// caller can't spam audit-log rows for arbitrary contracts.
export async function recordContractView(req: any, res: Response) {
  try {
    const { id } = req.params;
    const { token } = req.body || {};
    if (!token) return res.status(400).json({ message: "Signing token is required" });
    const contract = await storage.getContractBySigningToken(token);
    if (!contract || contract.id !== id) {
      return res.status(403).json({ message: "Invalid signing token" });
    }

    const ipAddress = req.ip || req.connection?.remoteAddress || req.headers['x-forwarded-for'];
    const userAgent = req.headers['user-agent'];

    // Get location from IP (simplified for now)
    const location = {
      ip: ipAddress,
      userAgent: userAgent,
      timestamp: new Date().toISOString()
    };

    await storage.recordContractView(id, {
      ipAddress: ipAddress as string,
      location: JSON.stringify(location),
      userAgent: userAgent as string
    });

    res.json({ success: true });
  } catch (error: any) {
    console.error("Error recording contract view:", error);
    res.status(500).json({ message: "Failed to record view" });
  }
}

// Public — the signing token IS the authentication. Verified against the
// contract id below; mismatch / expired contract → 400.
export async function signContract(req: any, res: Response) {
  try {
    const { id } = req.params;
    const { signature, token } = req.body;
    
    if (!signature?.trim()) {
      return res.status(400).json({ message: "Signature is required" });
    }

    // Verify the token
    const contract = await storage.getContractBySigningToken(token);
    if (!contract || contract.id !== id) {
      return res.status(400).json({ message: "Invalid signing token" });
    }

    if (contract.signedAt) {
      return res.status(400).json({ message: "Contract already signed or acknowledged" });
    }

    const ipAddress = req.ip || req.connection?.remoteAddress || req.headers['x-forwarded-for'];
    const userAgent = req.headers['user-agent'];
    
    // Get location from IP (simplified for now)
    const location = {
      ip: ipAddress,
      userAgent: userAgent,
      timestamp: new Date().toISOString(),
      city: "Unknown", // Would normally use IP geolocation service
      country: "Unknown"
    };

    await storage.signContract(id, {
      signature: signature.trim(),
      ipAddress: ipAddress as string,
      location: JSON.stringify(location),
      userAgent: userAgent as string
    });
    
    // Send confirmation email (you can implement this later)
    // await sendContractSignedEmail(contract);
    
    res.json({
      success: true,
      message: (contract as any).signingMode === 'acknowledgment'
        ? "Contract acknowledged successfully"
        : "Contract signed successfully",
    });
  } catch (error: any) {
    console.error("Error signing contract:", error);
    res.status(500).json({ message: "Failed to sign contract" });
  }
}

// Get pending signature requests for the current user
export async function listPendingSignatures(req: any, res: Response) {
  try {
    const userId = req.user?.id;
    const userType = req.user?.userType;
    
    if (userType !== 'worker') {
      return res.json([]); // Only workers have contracts to sign
    }

    const worker = await storage.getWorkerByUserId(userId);
    if (!worker) return res.json([]);
    const pendingContracts = await storage.getPendingSignatureContracts(worker.id);
    res.json(pendingContracts.map((c: any) => withoutClientBilling(withoutAcknowledgmentNote(c))));
  } catch (error: any) {
    console.error("Error fetching pending signature contracts:", error);
    res.status(500).json({ message: "Failed to fetch pending contracts" });
  }
}

// The worker's in-app Sign button. Only hashes are stored, so this makes a new link,
// which replaces the emailed one.
export async function createSigningLink(req: any, res: Response) {
  try {
    const contract: any = await storage.getContract(req.params.id);
    const worker = req.user?.userType === 'worker' ? await storage.getWorkerByUserId(req.user.id) : undefined;
    if (!contract || !worker || contract.workerId !== worker.id) {
      return res.status(404).json({ message: "Contract not found" });
    }
    if (contract.signedAt || !contract.signingToken || !contract.emailSentAt) {
      return res.status(409).json({ message: "This contract is not waiting for your signature" });
    }
    const signingToken = newToken();
    await storage.updateContractSigningInfo(contract.id, { signingToken });
    res.json({ path: `${contract.signingMode === 'acknowledgment' ? '/acknowledge' : '/sign'}/${signingToken}` });
  } catch (error: any) {
    console.error("Error creating signing link:", error?.message || error);
    res.status(500).json({ message: "Failed to open the contract for signing" });
  }
}

// Send contract for signing via email
export async function sendForSigning(req: any, res: Response) {
  try {
    const { id } = req.params;
    const userId = req.user?.id;

    const contract = await storage.getContract(id);
    if (!contract) {
      return res.status(404).json({ message: "Contract not found" });
    }

    // Check permissions
    const userType = req.user?.userType;
    if (userType !== 'sdp_internal') {
      const business = await storage.getPrimaryBusinessForUser(userId);
      if (!business || contract.businessId !== business.id) {
        return res.status(403).json({ message: "Unauthorized" });
      }
    }

    // Signed outside the platform: no document to render; the worker gets a summary of
    // the key terms to acknowledge instead (shared/contractSummary.ts).
    const isAcknowledgment = (contract as any).signingMode === 'acknowledgment';

    // Re-render the contract document right before sending so it picks up remuneration lines,
    // role title, job description and any other variables that may have been filled in
    // *after* the contract was originally created. The document is stored in DB so the
    // worker sees the latest version on the signing page.
    try {
      if (!isAcknowledgment && (contract as any).templateId) {
        const regen = await storage.generateUniversalContract(
          (contract as any).templateId,
          contract.businessId,
          contract.workerId,
          {
            contractId: contract.id,
            agreementDate: new Date().toLocaleDateString(),
            serviceDescription: (contract as any).jobDescription || '',
            startDate: contract.startDate,
            endDate: contract.endDate || '',
            rateAmount: contract.rate,
            rateCurrency: contract.currency,
            rateType: contract.rateType || 'hourly',
            noticePeriodDays: (contract as any).noticePeriodDays || 30,
          },
        );
        if (regen?.content) {
          await storage.updateContract(id, { contractDocument: regen.content } as any);
        }
      }
    } catch (regenErr: any) {
      console.error('[contract] re-render before send-for-signing failed:', regenErr?.message);
      // fall through — sending still proceeds with whatever document is on the contract row
    }

    // Only the hash is stored, so every send makes a new link and the previous one stops working.
    const signingToken = newToken();

    // Refresh emailSentAt so audit trail still records this resend.
    await storage.updateContractSigningInfo(id, {
      signingToken,
      emailSentAt: new Date()
    });

    // Build the link using FRONTEND_URL for correct domain. Both public routes render the
    // same page; the path only makes the email read naturally.
    const frontendUrl = getEmailBaseUrl();
    const signingLink = `${frontendUrl}${isAcknowledgment ? '/acknowledge' : '/sign'}/${signingToken}`;

    // Get worker and business details for the email
    const worker = await storage.getWorkerById(contract.workerId);
    const business = await storage.getBusinessById(contract.businessId);

    let emailSent = false;
    if (worker?.email) {
      const workerName = `${worker.firstName || ''} ${worker.lastName || ''}`.trim();
      const businessName = business?.name || 'Unknown Business';
      const contractType = (contract.employmentType || '').replace(/_/g, ' ').replace(/\b\w/g, (l: string) => l.toUpperCase());

      if (isAcknowledgment) {
        const c: any = contract;
        const [roleTitle, country, customerBusiness, thirdPartyBusiness, rateLines, remunerationLines] = await Promise.all([
          c.roleTitleId ? storage.getRoleTitle(c.roleTitleId).catch(() => null) : Promise.resolve(null),
          c.countryId ? storage.getCountryById(c.countryId).catch(() => null) : Promise.resolve(null),
          c.customerBusinessId ? storage.getBusinessById(c.customerBusinessId).catch(() => null) : Promise.resolve(null),
          c.thirdPartyBusinessId ? storage.getThirdPartyBusinessById(c.thirdPartyBusinessId).catch(() => null) : Promise.resolve(null),
          c.rateStructure === 'multiple' ? storage.getContractRateLines(c.id).catch(() => []) : Promise.resolve([]),
          storage.getRemunerationLinesByContractId(c.id).catch(() => []),
        ]);
        const rows = buildContractSummary(c, {
          worker,
          business,
          hostClient: customerBusiness ? { name: customerBusiness.name, address: (customerBusiness as any).address ?? null } : null,
          roleTitle,
          country: country ? { name: country.name, code: (country as any).code ?? null } : null,
          thirdPartyBusiness: thirdPartyBusiness ? { name: (thirdPartyBusiness as any).name } : null,
          rateLines: rateLines as any[],
          remunerationLines: remunerationLines as any[],
        });
        emailSent = await emailService.sendContractAcknowledgmentEmail({
          to: worker.email,
          workerName,
          businessName,
          contractLabel: c.contractName || roleTitle?.title || c.customRoleTitle || `${contractType} contract`,
          rows,
          acknowledgeLink: signingLink,
        });
      } else {
        emailSent = await emailService.sendContractSigningEmail(
          worker.email,
          workerName,
          businessName,
          contractType,
          signingLink
        );
      }
      if (!emailSent) {
        console.warn(`[contract] ${isAcknowledgment ? 'acknowledgment' : 'signing'} email not sent for ${id} (no RESEND_API_KEY or provider error)`);
      }
    }

    res.json({
      success: true,
      message: isAcknowledgment ? "Contract sent for acknowledgment" : "Contract sent for signing",
      emailSent,
    });
  } catch (error: any) {
    console.error("Error sending contract for signing:", error);
    res.status(500).json({ message: "Failed to send contract" });
  }
}

// Contract Recall route
export async function recallContract(req: any, res: Response) {
  try {
    const { id } = req.params;
    const userId = req.user?.id;
    const userType = req.user?.userType;

    const contract = await storage.getContract(id);
    if (!contract) return res.status(404).json({ message: "Contract not found" });

    // Permission check
    if (userType !== 'sdp_internal') {
      const business = await storage.getPrimaryBusinessForUser(userId);
      if (!business || contract.businessId !== business.id) {
        return res.status(403).json({ message: "Unauthorized" });
      }
    }

    // Find active contract instances and expire them
    const allInstances = await storage.getContractInstances();
    const activeInstances = allInstances.filter((ci: any) => ci.contractId === id && !['expired', 'cancelled'].includes(ci.signatureStatus));
    for (const ci of activeInstances) {
      await storage.updateContractInstanceStatus(ci.id, { signatureStatus: 'expired' });
    }

    // Reset contract status to ready_to_issue
    await storage.updateContractStatus(id, 'ready_to_issue');

    const updated = await storage.getContract(id);
    res.json(updated);
  } catch (error: any) {
    console.error("Error recalling contract:", error);
    res.status(500).json({ message: "Failed to recall contract" });
  }
}
