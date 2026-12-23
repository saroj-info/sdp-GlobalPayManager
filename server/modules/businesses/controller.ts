/** Customer businesses and their host clients. */
import type { Response } from "express";
import { sendResult } from "../../lib/result";
import * as service from "./service";

export async function createBusiness(req: any, res: Response) {
  try {
    return sendResult(res, await service.createBusiness({ actor: req.user, body: req.body }));
  } catch (error: any) {
    console.error("Error creating business:", error);
    res.status(400).json({ message: "Failed to create business" });
  }
}

export async function listBusinesses(req: any, res: Response) {
  try {
    return sendResult(res, await service.listBusinesses({ actor: req.user, query: req.query }));
  } catch (error: any) {
    console.error("Error fetching businesses:", error);
    res.status(500).json({ message: "Failed to fetch businesses" });
  }
}

export async function listHostClients(req: any, res: Response) {
  try {
    return sendResult(res, await service.listHostClients({ actor: req.user }));
  } catch (error: any) {
    console.error("Error fetching host clients:", error);
    res.status(500).json({ message: "Failed to fetch host clients" });
  }
}

export async function createHostClient(req: any, res: Response) {
  try {
    return sendResult(res, await service.createHostClient({ actor: req.user, body: req.body }));
  } catch (error: any) {
    console.error("Error creating host client:", error);
    res.status(500).json({ message: "Failed to create host client" });
  }
}

export async function getMyBusiness(req: any, res: Response) {
  try {
    return sendResult(res, await service.getMyBusiness({ actor: req.user }));
  } catch (error: any) {
    console.error("Error fetching business:", error);
    res.status(500).json({ message: "Failed to fetch business" });
  }
}
