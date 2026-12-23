/** Countries and the SDP entity in each of them. */
import type { Request, Response } from "express";
import { z } from "zod";
import { sendResult } from "../../lib/result";
import * as service from "./service";

export async function listCountriesForAdmin(_req: any, res: Response) {
  try {
    return sendResult(res, await service.listCountriesForAdmin());
  } catch (error: any) {
    console.error("Error fetching all countries:", error);
    res.status(500).json({ message: "Failed to fetch countries" });
  }
}

export async function createCountry(req: any, res: Response) {
  try {
    return sendResult(res, await service.createCountry({ body: req.body, actor: req.user }));
  } catch (error: any) {
    console.error("Error creating country:", error);
    
    if (error instanceof z.ZodError) {
      return res.status(400).json({ 
        message: "Validation failed",
        errors: error.errors.map(err => ({
          field: err.path.join('.'),
          message: err.message
        }))
      });
    }
    
    res.status(500).json({ message: "Failed to create country" });
  }
}

export async function getCountry(req: any, res: Response) {
  try {
    return sendResult(res, await service.getCountry({ params: req.params }));
  } catch (error: any) {
    console.error("Error fetching country:", error);
    res.status(500).json({ message: "Failed to fetch country" });
  }
}

export async function updateCountry(req: any, res: Response) {
  try {
    return sendResult(res, await service.updateCountry({ params: req.params, body: req.body }));
  } catch (error: any) {
    console.error("Error updating country:", error);
    
    if (error instanceof z.ZodError) {
      return res.status(400).json({ 
        message: "Validation failed",
        errors: error.errors.map(err => ({
          field: err.path.join('.'),
          message: err.message
        }))
      });
    }
    
    if (error.message?.includes('not found')) {
      return res.status(404).json({ message: "Country not found" });
    }
    
    res.status(500).json({ message: "Failed to update country" });
  }
}

export async function deactivateCountry(req: any, res: Response) {
  try {
    return sendResult(res, await service.deactivateCountry({ params: req.params }));
  } catch (error: any) {
    console.error("Error deleting country:", error);
    
    if (error.message?.includes('not found')) {
      return res.status(404).json({ message: "Country not found" });
    }
    
    res.status(500).json({ message: "Failed to deactivate country" });
  }
}

export async function activateCountry(req: any, res: Response) {
  try {
    return sendResult(res, await service.activateCountry({ params: req.params }));
  } catch (error: any) {
    console.error("Error reactivating country:", error);
    
    if (error.message?.includes('not found')) {
      return res.status(404).json({ message: "Country not found" });
    }
    
    res.status(500).json({ message: "Failed to reactivate country" });
  }
}

export async function getCountryEntities(req: any, res: Response) {
  try {
    return sendResult(res, await service.getCountryEntities({ params: req.params }));
  } catch (error: any) {
    console.error("Error fetching country entities:", error);
    res.status(500).json({ message: "Failed to fetch country entities" });
  }
}

export async function updateCountryNotes(req: any, res: Response) {
  try {
    return sendResult(res, await service.updateCountryNotes({ params: req.params, body: req.body }));
  } catch (error: any) {
    console.error("Error updating country notes:", error);
    if (error.message?.includes('not found')) {
      return res.status(404).json({ message: "Country not found" });
    }
    res.status(500).json({ message: "Failed to update country notes" });
  }
}

export async function listCountries(_req: Request, res: Response) {
  try {
    return sendResult(res, await service.listCountries());
  } catch (error: any) {
    console.error("Error fetching countries:", error);
    res.status(500).json({ message: "Failed to fetch countries" });
  }
}

export async function sendEntityInfo(req: Request, res: Response) {
  try {
    return sendResult(res, await service.sendEntityInfo({ params: req.params, body: req.body, actor: req.user }));
  } catch (error: any) {
    console.error("Error sending entity information email:", error);
    
    // Handle Zod validation errors
    if (error instanceof z.ZodError) {
      return res.status(400).json({ 
        error: "Validation failed", 
        details: error.errors.map(err => ({
          field: err.path.join('.'),
          message: err.message
        }))
      });
    }
    
    res.status(500).json({ error: "Failed to send entity information email" });
  }
}
