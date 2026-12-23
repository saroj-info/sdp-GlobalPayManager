/** Password reset and change. */
import type { Response } from "express";
import { z } from "zod";
import { sendResult } from "../../../lib/result";
import * as service from "./service";

export async function requestPasswordReset(req: any, res: Response) {
  try {
    return sendResult(res, await service.requestPasswordReset({ body: req.body }));
  } catch (error: any) {
    console.error("Password reset request error:", error);
    if (error instanceof z.ZodError) {
      return res.status(400).json({ 
        message: "Invalid email address", 
        errors: error.errors 
      });
    }
    res.status(500).json({ message: "Unable to process request. Please try again." });
  }
}

export async function resetPassword(req: any, res: Response) {
  try {
    return sendResult(res, await service.resetPassword({ body: req.body }));
  } catch (error: any) {
    console.error("Password reset error:", error);
    if (error instanceof z.ZodError) {
      return res.status(400).json({ 
        message: "Invalid input", 
        errors: error.errors 
      });
    }
    res.status(500).json({ message: "Unable to reset password. Please try again." });
  }
}

export async function changePassword(req: any, res: Response) {
  try {
    return sendResult(res, await service.changePassword({ actor: req.user, body: req.body }));
  } catch (error: any) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ message: error.errors[0]?.message || 'Invalid input' });
    }
    console.error('Change password error:', error);
    res.status(500).json({ message: 'Failed to update password' });
  }
}
