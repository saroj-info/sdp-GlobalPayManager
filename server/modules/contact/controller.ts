/** Public contact form. */
import type { Response } from "express";
import { sendResult } from "../../lib/result";
import * as service from "./service";

export async function submitContactForm(req: any, res: Response) {
  try {
    return sendResult(res, await service.submitContactForm({ body: req.body }));
  } catch (error: any) {
    console.error('Error processing contact form:', error);
    res.status(500).json({ 
      message: 'Failed to process contact form submission',
      success: false 
    });
  }
}
