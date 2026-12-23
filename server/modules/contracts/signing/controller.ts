/** Sending, viewing, signing and recalling a contract. */
import type { Response } from "express";
import { sendResult } from "../../../lib/result";
import * as service from "./service";

export async function getContractForSigning(req: any, res: Response) {
  try {
    return sendResult(res, await service.getContractForSigning({ params: req.params }));
  } catch (error: any) {
    console.error("Error fetching contract for signing:", error);
    res.status(500).json({ message: "Failed to fetch contract" });
  }
}

export async function recordContractView(req: any, res: Response) {
  try {
    return sendResult(res, await service.recordContractView({ params: req.params, body: req.body, ip: req.ip || req.connection?.remoteAddress || req.headers['x-forwarded-for'], userAgent: req.headers['user-agent'] }));
  } catch (error: any) {
    console.error("Error recording contract view:", error);
    res.status(500).json({ message: "Failed to record view" });
  }
}

export async function signContract(req: any, res: Response) {
  try {
    return sendResult(res, await service.signContract({ params: req.params, body: req.body, ip: req.ip || req.connection?.remoteAddress || req.headers['x-forwarded-for'], userAgent: req.headers['user-agent'] }));
  } catch (error: any) {
    console.error("Error signing contract:", error);
    res.status(500).json({ message: "Failed to sign contract" });
  }
}

export async function listPendingSignatures(req: any, res: Response) {
  try {
    return sendResult(res, await service.listPendingSignatures({ actor: req.user }));
  } catch (error: any) {
    console.error("Error fetching pending signature contracts:", error);
    res.status(500).json({ message: "Failed to fetch pending contracts" });
  }
}

export async function createSigningLink(req: any, res: Response) {
  try {
    return sendResult(res, await service.createSigningLink({ params: req.params, actor: req.user }));
  } catch (error: any) {
    console.error("Error creating signing link:", error?.message || error);
    res.status(500).json({ message: "Failed to open the contract for signing" });
  }
}

export async function sendForSigning(req: any, res: Response) {
  try {
    return sendResult(res, await service.sendForSigning({ params: req.params, actor: req.user }));
  } catch (error: any) {
    console.error("Error sending contract for signing:", error);
    res.status(500).json({ message: "Failed to send contract" });
  }
}

export async function recallContract(req: any, res: Response) {
  try {
    return sendResult(res, await service.recallContract({ params: req.params, actor: req.user }));
  } catch (error: any) {
    console.error("Error recalling contract:", error);
    res.status(500).json({ message: "Failed to recall contract" });
  }
}
