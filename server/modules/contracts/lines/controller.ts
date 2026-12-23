/** Rate, tier discount, billing and remuneration lines of a contract. */
import type { Response } from "express";
import { sendResult } from "../../../lib/result";
import * as service from "./service";

export async function listRateLines(req: any, res: Response) {
  try {
    return sendResult(res, await service.listRateLines({ params: req.params, viewer: req.contractViewer }));
  } catch (error: any) {
    console.error("Error fetching contract rate lines:", error);
    res.status(500).json({ message: "Failed to fetch rate lines" });
  }
}

export async function listTierDiscounts(req: any, res: Response) {
  try {
    return sendResult(res, await service.listTierDiscounts({ params: req.params, actor: req.user }));
  } catch (error: any) {
    console.error("Error fetching contract tier discounts:", error?.message ?? String(error));
    res.status(500).json({ message: "Failed to fetch tier discounts" });
  }
}

export async function createRateLine(req: any, res: Response) {
  try {
    return sendResult(res, await service.createRateLine({ params: req.params, actor: req.user, body: req.body }));
  } catch (error: any) {
    console.error("Error creating contract rate line:", error);
    res.status(500).json({ message: "Failed to create rate line" });
  }
}

export async function replaceRateLines(req: any, res: Response) {
  try {
    return sendResult(res, await service.replaceRateLines({ params: req.params, body: req.body, actor: req.user }));
  } catch (error: any) {
    console.error("Error replacing contract rate lines:", error);
    res.status(500).json({ message: "Failed to replace rate lines" });
  }
}

export async function updateRateLine(req: any, res: Response) {
  try {
    return sendResult(res, await service.updateRateLine({ params: req.params, actor: req.user, body: req.body, contract: req.contract }));
  } catch (error: any) {
    res.status(500).json({ message: "Failed to update rate line" });
  }
}

export async function deleteRateLine(req: any, res: Response) {
  try {
    return sendResult(res, await service.deleteRateLine({ params: req.params }));
  } catch (error: any) {
    res.status(500).json({ message: "Failed to delete rate line" });
  }
}

export async function listBillingLines(req: any, res: Response) {
  try {
    return sendResult(res, await service.listBillingLines({ params: req.params }));
  } catch (error: any) {
    console.error("Error fetching contract billing lines:", error);
    res.status(500).json({ message: "Failed to fetch billing lines" });
  }
}

export async function createBillingLine(req: any, res: Response) {
  try {
    return sendResult(res, await service.createBillingLine({ params: req.params, body: req.body }));
  } catch (error: any) {
    console.error("Error creating contract billing line:", error);
    res.status(500).json({ message: "Failed to create billing line" });
  }
}

export async function replaceBillingLines(req: any, res: Response) {
  try {
    return sendResult(res, await service.replaceBillingLines({ params: req.params, body: req.body }));
  } catch (error: any) {
    console.error("Error replacing contract billing lines:", error);
    res.status(500).json({ message: "Failed to replace billing lines" });
  }
}

export async function updateBillingLine(req: any, res: Response) {
  try {
    return sendResult(res, await service.updateBillingLine({ params: req.params, body: req.body }));
  } catch (error: any) {
    console.error("Error updating billing line:", error);
    res.status(500).json({ message: "Failed to update billing line" });
  }
}

export async function deleteBillingLine(req: any, res: Response) {
  try {
    return sendResult(res, await service.deleteBillingLine({ params: req.params }));
  } catch (error: any) {
    res.status(500).json({ message: "Failed to delete billing line" });
  }
}

export async function listRemunerationLines(req: any, res: Response) {
  try {
    return sendResult(res, await service.listRemunerationLines({ params: req.params }));
  } catch (error: any) {
    res.status(500).json({ message: "Failed to fetch remuneration lines" });
  }
}

export async function createRemunerationLine(req: any, res: Response) {
  try {
    return sendResult(res, await service.createRemunerationLine({ params: req.params, body: req.body }));
  } catch (error: any) {
    res.status(500).json({ message: "Failed to create remuneration line" });
  }
}

export async function updateRemunerationLine(req: any, res: Response) {
  try {
    return sendResult(res, await service.updateRemunerationLine({ params: req.params, body: req.body }));
  } catch (error: any) {
    console.error('Error updating remuneration line:', error);
    res.status(500).json({ message: "Failed to update remuneration line" });
  }
}

export async function deleteRemunerationLine(req: any, res: Response) {
  try {
    return sendResult(res, await service.deleteRemunerationLine({ params: req.params }));
  } catch (error: any) {
    res.status(500).json({ message: "Failed to delete remuneration line" });
  }
}
