/** Margin payments to businesses. */
import type { Response } from "express";
import { sendResult } from "../../lib/result";
import * as service from "./service";

export async function listMarginPayments(req: any, res: Response) {
  try {
    return sendResult(res, await service.listMarginPayments({ query: req.query, actor: req.user }));
  } catch (error: any) {
    console.error('Error fetching margin payments:', error);
    res.status(500).json({ message: 'Failed to fetch margin payments' });
  }
}

export async function createMarginPayment(req: any, res: Response) {
  try {
    return sendResult(res, await service.createMarginPayment({ actor: req.user, body: req.body }));
  } catch (error: any) {
    console.error('Error creating margin payment:', error);
    res.status(500).json({ message: 'Failed to create margin payment' });
  }
}

export async function updateMarginPayment(req: any, res: Response) {
  try {
    return sendResult(res, await service.updateMarginPayment({ params: req.params, actor: req.user, body: req.body }));
  } catch (error: any) {
    console.error('Error updating margin payment:', error);
    res.status(500).json({ message: 'Failed to update margin payment' });
  }
}

export async function deleteMarginPayment(req: any, res: Response) {
  try {
    return sendResult(res, await service.deleteMarginPayment({ params: req.params, actor: req.user }));
  } catch (error: any) {
    console.error('Error deleting margin payment:', error);
    res.status(500).json({ message: 'Failed to delete margin payment' });
  }
}
