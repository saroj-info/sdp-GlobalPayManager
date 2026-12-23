/** Payslips and their files. */
import type { Request, Response } from "express";
import { clientErrorMessage } from "../../lib/dbError";
import { sendResult } from "../../lib/result";
import { ObjectNotFoundError } from "../../objectStorage";
import { storage } from "../../storage";
import { claimUploadedObject, DOCUMENT_LIMITS, UPLOAD_CODE } from "../../uploadClaims";
import * as service from "./service";

export async function listPayslips(req: any, res: Response) {
  try {
    return sendResult(res, await service.listPayslips({ actor: req.user }));
  } catch (error: any) {
    console.error("Error fetching payslips:", error?.message ?? error);
    res.status(500).json({ message: "Failed to fetch payslips" });
  }
}

export async function listPayslipsByBusiness(req: any, res: Response) {
  try {
    return sendResult(res, await service.listPayslipsByBusiness({ params: req.params, actor: req.user }));
  } catch (error: any) {
    console.error("Error fetching business payslips:", error);
    res.status(500).json({ message: "Failed to fetch business payslips" });
  }
}

export async function listPayslipsByWorker(req: any, res: Response) {
  try {
    return sendResult(res, await service.listPayslipsByWorker({ params: req.params, actor: req.user }));
  } catch (error: any) {
    console.error("Error fetching worker payslips:", error);
    res.status(500).json({ message: "Failed to fetch worker payslips" });
  }
}

export async function getPayslipDownloadUrl(req: any, res: Response) {
  try {
    return sendResult(res, await service.getPayslipDownloadUrl({ actor: req.user, params: req.params }));
  } catch (error: any) {
    if (error instanceof ObjectNotFoundError) return res.status(404).json({ message: "The document is not available. Upload it again." });
    console.error("Error generating payslip download URL:", error?.message ?? error);
    res.status(500).json({ message: "Failed to generate download URL" });
  }
}

export async function createPayslip(req: any, res: Response) {
  try {
    return sendResult(res, await service.createPayslip({ actor: req.user, body: req.body }));
  } catch (error: any) {
    // Defensive logging: Node v25's util.inspect crashes on certain error
    // shapes (e.g. some Zod / drizzle wrappers) → take down the whole
    // process. Stringify the bits we actually care about so the handler
    // can keep running and the client still gets a 400 back.
    const safe = {
      name: error?.name,
      message: error?.message,
      code: error?.code,
      issues: error?.issues, // Zod
    };
    try {
      console.error("Error creating payslip:", JSON.stringify(safe));
    } catch {
      console.error("Error creating payslip (unloggable):", error?.message);
    }
    // Surface the validation message so the toast tells the user WHY.
    const message = error?.issues
      ? `Validation error: ${error.issues.map((i: any) => `${i.path?.join('.')}: ${i.message}`).join('; ')}`
      : (clientErrorMessage(error, 'Failed to create payslip'));
    res.status(400).json({ message });
  }
}

export async function updatePayslip(req: any, res: Response) {
  try {
    return sendResult(res, await service.updatePayslip({ actor: req.user, params: req.params, body: req.body }));
  } catch (error: any) {
    const safe = { name: error?.name, message: error?.message, code: error?.code, issues: error?.issues };
    try { console.error("Error updating payslip:", JSON.stringify(safe)); } catch {}
    const message = error?.issues
      ? `Validation error: ${error.issues.map((i: any) => `${i.path?.join('.')}: ${i.message}`).join('; ')}`
      : (clientErrorMessage(error, 'Failed to update payslip'));
    res.status(400).json({ message });
  }
}

export async function deletePayslip(req: any, res: Response) {
  try {
    return sendResult(res, await service.deletePayslip({ actor: req.user, params: req.params }));
  } catch (error: any) {
    console.error("Error deleting payslip:", error?.message ?? error);
    res.status(400).json({ message: clientErrorMessage(error, 'Failed to delete payslip') });
  }
}

export async function claimPayslipDocument(req: Request, res: Response) {
  if (!req.body.payslipURL) {
    return res.status(400).json({ error: "payslipURL is required" });
  }

  const userId = req.user?.id;
  if (!userId) {
    return res.status(401).json({ message: "Unauthorized" });
  }
  const user = await storage.getUser(userId);

  if (!user || (user.userType !== 'sdp_internal' && req.user?.userType !== 'business_user')) {
    return res.status(403).json({ message: "Access denied." });
  }

  try {
    const claimed = await claimUploadedObject(userId, req.body.payslipURL, DOCUMENT_LIMITS);
    if (!claimed.ok) return res.status(claimed.status).json({ message: claimed.message, code: UPLOAD_CODE[claimed.reason] });
    res.status(200).json({ objectPath: claimed.data.objectPath });
  } catch (error: any) {
    console.error("Error setting payslip document:", error);
    res.status(500).json({ error: "Internal server error" });
  }
}
