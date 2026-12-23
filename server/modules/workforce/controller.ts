/** Workers. */
import type { Response } from "express";
import { z } from "zod";
import { pgErrorCode } from "../../lib/dbError";
import { sendResult } from "../../lib/result";
import * as service from "./service";

export async function listAllWorkers(req: any, res: Response) {
  try {
    return sendResult(res, await service.listAllWorkers({ actor: req.user }));
  } catch (error: any) {
    console.error("Error fetching workers:", error);
    res.status(500).json({ message: "Failed to fetch workers" });
  }
}

export async function listProvidedWorkers(req: any, res: Response) {
  try {
    return sendResult(res, await service.listProvidedWorkers({ actor: req.user }));
  } catch (error: any) {
    console.error("Error fetching provided workers:", error);
    res.status(500).json({ message: "Failed to fetch provided workers" });
  }
}

export async function createWorker(req: any, res: Response) {
  try {
    return sendResult(res, await service.createWorker({ actor: req.user, body: req.body }));
  } catch (error: any) {
    console.error("Error creating worker:", error);
    
    // Handle Zod validation errors
    if (error instanceof z.ZodError) {
      const errorMessages = error.errors.map(err => `${err.path.join('.')}: ${err.message}`).join(', ');
      return res.status(400).json({ 
        message: "Validation error", 
        details: errorMessages
      });
    }
    
    // Handle database constraint errors
    if (error && typeof error === 'object' && 'code' in error) {
      if (pgErrorCode(error) === '23505') {
        return res.status(400).json({ message: "A worker with this email already exists" });
      }
      if (pgErrorCode(error) === '23503') {
        return res.status(400).json({ message: "Invalid business or country reference" });
      }
      if (pgErrorCode(error) === '23502') {
        return res.status(400).json({ message: "Missing required fields. Please fill in all required information." });
      }
    }
    
    res.status(400).json({ message: "Failed to create worker. Please check your information and try again." });
  }
}

export async function getMyWorkerProfile(req: any, res: Response) {
  try {
    return sendResult(res, await service.getMyWorkerProfile({ actor: req.user }));
  } catch (error: any) {
    console.error('Error fetching worker profile:', error);
    res.status(500).json({ message: 'Failed to fetch worker profile' });
  }
}

export async function updateMyWorkerProfile(req: any, res: Response) {
  try {
    return sendResult(res, await service.updateMyWorkerProfile({ actor: req.user, body: req.body }));
  } catch (error: any) {
    console.error('Error updating worker profile:', error);
    res.status(500).json({ message: 'Failed to update worker profile' });
  }
}

export async function updateWorker(req: any, res: Response) {
  try {
    return sendResult(res, await service.updateWorker({ actor: req.user, params: req.params, body: req.body }));
  } catch (error: any) {
    console.error('Error updating worker:', error);
    res.status(500).json({ message: 'Failed to update worker' });
  }
}

export async function getWorkerLockStatus(req: any, res: Response) {
  try {
    return sendResult(res, await service.getWorkerLockStatus({ params: req.params, actor: req.user }));
  } catch (error: any) {
    console.error('Error fetching worker lock status:', error?.message || error);
    res.status(500).json({ message: 'Failed to fetch worker lock status' });
  }
}

export async function getWorkerChangeLog(req: any, res: Response) {
  try {
    return sendResult(res, await service.getWorkerChangeLog({ params: req.params, query: req.query, actor: req.user }));
  } catch (error: any) {
    console.error('Error fetching worker change log:', error?.message || error);
    res.status(500).json({ message: 'Failed to fetch worker change log' });
  }
}

export async function unlinkWorkerFromBusiness(req: any, res: Response) {
  try {
    return sendResult(res, await service.unlinkWorkerFromBusiness({ actor: req.user, params: req.params, body: req.body }));
  } catch (error: any) {
    console.error('Error unlinking worker from business:', error?.message || error);
    res.status(500).json({ message: 'Failed to unlink worker from business' });
  }
}

export async function resendWorkerInvitation(req: any, res: Response) {
  try {
    return sendResult(res, await service.resendWorkerInvitation({ params: req.params, actor: req.user }));
  } catch (error: any) {
    console.error('Error resending invitation:', error?.message || error);
    res.status(500).json({ message: 'Failed to resend invitation' });
  }
}
