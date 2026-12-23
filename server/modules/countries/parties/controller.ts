/** Shareholders, directors and tax advisors of a country's entity, their contacts and fees. */
import type { Response } from "express";
import { sendResult } from "../../../lib/result";
import * as service from "./service";

export async function listParties(req: any, res: Response) {
  try {
    return sendResult(res, await service.listParties({ params: req.params, query: req.query }));
  } catch (error: any) {
    console.error("Error fetching country parties:", error);
    res.status(500).json({ message: "Failed to fetch country parties" });
  }
}

export async function createParty(req: any, res: Response) {
  try {
    return sendResult(res, await service.createParty({ params: req.params, body: req.body }));
  } catch (error: any) {
    console.error("Error creating country party:", error);
    if (error.name === 'ZodError') {
      return res.status(400).json({ message: "Invalid data format", errors: error.errors });
    }
    res.status(500).json({ message: "Failed to create country party" });
  }
}

export async function getParty(req: any, res: Response) {
  try {
    return sendResult(res, await service.getParty({ params: req.params }));
  } catch (error: any) {
    console.error("Error fetching country party:", error);
    res.status(500).json({ message: "Failed to fetch country party" });
  }
}

export async function updateParty(req: any, res: Response) {
  try {
    return sendResult(res, await service.updateParty({ params: req.params, body: req.body }));
  } catch (error: any) {
    console.error("Error updating country party:", error);
    if (error.name === 'ZodError') {
      return res.status(400).json({ message: "Invalid data format", errors: error.errors });
    }
    if (error.message?.includes('not found')) {
      return res.status(404).json({ message: "Country party not found" });
    }
    res.status(500).json({ message: "Failed to update country party" });
  }
}

export async function deleteParty(req: any, res: Response) {
  try {
    return sendResult(res, await service.deleteParty({ params: req.params }));
  } catch (error: any) {
    console.error("Error deleting country party:", error);
    res.status(500).json({ message: "Failed to delete country party" });
  }
}

export async function listContacts(req: any, res: Response) {
  try {
    return sendResult(res, await service.listContacts({ params: req.params }));
  } catch (error: any) {
    console.error("Error fetching party contacts:", error);
    res.status(500).json({ message: "Failed to fetch party contacts" });
  }
}

export async function createContact(req: any, res: Response) {
  try {
    return sendResult(res, await service.createContact({ params: req.params, body: req.body }));
  } catch (error: any) {
    console.error("Error creating party contact:", error);
    if (error.name === 'ZodError') {
      return res.status(400).json({ message: "Invalid data format", errors: error.errors });
    }
    res.status(500).json({ message: "Failed to create party contact" });
  }
}

export async function updateContact(req: any, res: Response) {
  try {
    return sendResult(res, await service.updateContact({ params: req.params, body: req.body }));
  } catch (error: any) {
    console.error("Error updating party contact:", error);
    if (error.name === 'ZodError') {
      return res.status(400).json({ message: "Invalid data format", errors: error.errors });
    }
    if (error.message?.includes('not found')) {
      return res.status(404).json({ message: "Party contact not found" });
    }
    res.status(500).json({ message: "Failed to update party contact" });
  }
}

export async function deleteContact(req: any, res: Response) {
  try {
    return sendResult(res, await service.deleteContact({ params: req.params }));
  } catch (error: any) {
    console.error("Error deleting party contact:", error);
    res.status(500).json({ message: "Failed to delete party contact" });
  }
}

export async function listFees(req: any, res: Response) {
  try {
    return sendResult(res, await service.listFees({ params: req.params }));
  } catch (error: any) {
    console.error("Error fetching advisor fees:", error);
    res.status(500).json({ message: "Failed to fetch advisor fees" });
  }
}

export async function createFee(req: any, res: Response) {
  try {
    return sendResult(res, await service.createFee({ params: req.params, body: req.body }));
  } catch (error: any) {
    console.error("Error creating advisor fee:", error);
    if (error.name === 'ZodError') {
      return res.status(400).json({ message: "Invalid data format", errors: error.errors });
    }
    res.status(500).json({ message: "Failed to create advisor fee" });
  }
}

export async function updateFee(req: any, res: Response) {
  try {
    return sendResult(res, await service.updateFee({ params: req.params, body: req.body }));
  } catch (error: any) {
    console.error("Error updating advisor fee:", error);
    if (error.name === 'ZodError') {
      return res.status(400).json({ message: "Invalid data format", errors: error.errors });
    }
    if (error.message?.includes('not found')) {
      return res.status(404).json({ message: "Advisor fee not found" });
    }
    res.status(500).json({ message: "Failed to update advisor fee" });
  }
}

export async function deleteFee(req: any, res: Response) {
  try {
    return sendResult(res, await service.deleteFee({ params: req.params }));
  } catch (error: any) {
    console.error("Error deleting advisor fee:", error);
    res.status(500).json({ message: "Failed to delete advisor fee" });
  }
}
