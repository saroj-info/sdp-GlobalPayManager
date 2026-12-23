/** Pay items. */
import type { Response } from "express";
import { sendResult } from "../../lib/result";
import * as service from "./service";

export async function listPayItems(req: any, res: Response) {
  try {
    return sendResult(res, await service.listPayItems({ actor: req.user, query: req.query }));
  } catch (error: any) {
    console.error('Error fetching pay items:', error);
    res.status(500).json({ message: 'Failed to fetch pay items' });
  }
}

export async function createPayItem(req: any, res: Response) {
  try {
    return sendResult(res, await service.createPayItem({ actor: req.user, body: req.body }));
  } catch (error: any) {
    console.error('Error creating pay item:', error);
    res.status(500).json({ message: 'Failed to create pay item' });
  }
}

export async function updatePayItem(req: any, res: Response) {
  try {
    return sendResult(res, await service.updatePayItem({ params: req.params, actor: req.user, body: req.body }));
  } catch (error: any) {
    console.error('Error updating pay item:', error);
    res.status(500).json({ message: 'Failed to update pay item' });
  }
}

export async function deletePayItem(req: any, res: Response) {
  try {
    return sendResult(res, await service.deletePayItem({ params: req.params, actor: req.user }));
  } catch (error: any) {
    console.error('Error deleting pay item:', error);
    res.status(500).json({ message: 'Failed to delete pay item' });
  }
}
