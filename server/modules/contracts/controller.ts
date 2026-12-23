/** Contracts: list, create, edit and change history. */
import type { Response } from "express";
import { z } from "zod";
import { clientErrorMessage, pgErrorCode } from "../../lib/dbError";
import { sendResult } from "../../lib/result";
import * as service from "./service";

export async function listAllContracts(req: any, res: Response) {
  try {
    return sendResult(res, await service.listAllContracts({ actor: req.user }));
  } catch (error: any) {
    console.error("Error fetching contracts:", error);
    res.status(500).json({ message: "Failed to fetch contracts" });
  }
}

export async function listContractsByBusiness(req: any, res: Response) {
  try {
    return sendResult(res, await service.listContractsByBusiness({ actor: req.user, params: req.params }));
  } catch (error: any) {
    console.error("Error fetching contracts by business:", error);
    res.status(500).json({ message: "Failed to fetch contracts" });
  }
}

export async function listContractsByWorker(req: any, res: Response) {
  try {
    return sendResult(res, await service.listContractsByWorker({ actor: req.user, params: req.params }));
  } catch (error: any) {
    console.error("Error fetching contracts by worker:", error);
    res.status(500).json({ message: "Failed to fetch contracts" });
  }
}

export async function createContract(req: any, res: Response) {
  try {
    return sendResult(res, await service.createContract({ actor: req.user, body: req.body, ip: req.ip || req.connection?.remoteAddress || req.headers['x-forwarded-for'], userAgent: req.headers['user-agent'] }));
  } catch (error: any) {
    console.error("Error creating contract:", error);
    console.error("Error details:", { message: error?.message, code: error?.code, detail: error?.detail, stack: error?.stack });

    if (error instanceof z.ZodError) {
      const errorMessages = error.errors.map(err => `${err.path.join('.')}: ${err.message}`).join(', ');
      return res.status(400).json({
        message: "Validation error",
        details: errorMessages
      });
    }

    if (error && typeof error === 'object' && 'code' in error) {
      if (pgErrorCode(error) === '23505') {
        return res.status(400).json({ message: "A contract with these details already exists" });
      }
      if (pgErrorCode(error) === '23503') {
        return res.status(400).json({ message: "Invalid reference: Please check the worker, business, country, or template selection", details: error?.detail });
      }
      if (pgErrorCode(error) === '23502') {
        return res.status(400).json({ message: "Missing required fields. Please fill in all required contract information.", details: error?.detail });
      }
    }

    res.status(400).json({
      message: "Failed to create contract. Please check your information and try again.",
      details: clientErrorMessage(error, 'Unexpected error'),
    });
  }
}

export async function updateContract(req: any, res: Response) {
  try {
    return sendResult(res, await service.updateContract({ params: req.params, actor: req.user, body: req.body, ip: req.ip || req.connection?.remoteAddress || req.headers['x-forwarded-for'], userAgent: req.headers['user-agent'], viewer: req.contractViewer }));
  } catch (error: any) {
    console.error("Error updating contract:", error?.message || String(error));

    if (error instanceof z.ZodError) {
      const errorMessages = error.errors.map(err => `${err.path.join('.')}: ${err.message}`).join(', ');
      return res.status(400).json({ 
        message: "Validation error", 
        details: errorMessages
      });
    }
    
    if (error && typeof error === 'object' && 'code' in error) {
      if (pgErrorCode(error) === '23505') {
        return res.status(400).json({ message: "A contract with these details already exists" });
      }
      if (pgErrorCode(error) === '23503') {
        return res.status(400).json({ message: "Invalid reference: Please check the worker, business, country, or template selection" });
      }
      if (pgErrorCode(error) === '23502') {
        return res.status(400).json({ message: "Missing required fields. Please fill in all required contract information." });
      }
    }
    
    res.status(400).json({ message: "Failed to update contract. Please check your information and try again." });
  }
}

export async function refreshContractDocument(req: any, res: Response) {
  try {
    return sendResult(res, await service.refreshContractDocument({ params: req.params, actor: req.user }));
  } catch (error: any) {
    console.error("Error refreshing contract document:", error);
    res.status(500).json({ message: "Failed to refresh contract document" });
  }
}

export async function getContractChangeLog(req: any, res: Response) {
  try {
    return sendResult(res, await service.getContractChangeLog({ params: req.params, actor: req.user }));
  } catch (error: any) {
    console.error("Error fetching contract change-log:", error);
    res.status(500).json({ message: "Failed to fetch change log" });
  }
}

export async function renegotiateContract(req: any, res: Response) {
  try {
    return sendResult(res, await service.renegotiateContract({ params: req.params, actor: req.user }));
  } catch (error: any) {
    console.error("Error renegotiating contract:", error);
    res.status(500).json({ message: "Failed to renegotiate contract" });
  }
}
