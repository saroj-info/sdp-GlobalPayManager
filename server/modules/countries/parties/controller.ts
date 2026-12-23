/** Shareholders, directors and tax advisors of a country's entity, their contacts and fees. */
import type { Response } from "express";
import {
  insertCountryAdvisorFeeSchema,
  insertCountryPartyContactSchema,
  insertCountryPartySchema,
} from "@shared/schema";
import { storage } from "../../../storage";

// Country Parties Routes
// Get all parties for a country
export async function listParties(req: any, res: Response) {
  try {
    const { countryId } = req.params;
    const { type } = req.query;
    
    let parties;
    if (type && ['shareholder', 'director', 'tax_advisor'].includes(type)) {
      parties = await storage.getCountryPartiesByType(countryId, type as 'shareholder' | 'director' | 'tax_advisor');
    } else {
      parties = await storage.getCountryParties(countryId);
    }
    
    res.json(parties);
  } catch (error: any) {
    console.error("Error fetching country parties:", error);
    res.status(500).json({ message: "Failed to fetch country parties" });
  }
}

// Create new country party
export async function createParty(req: any, res: Response) {
  try {
    const { countryId } = req.params;
    const data = insertCountryPartySchema.parse({
      ...req.body,
      countryId
    });
    
    const party = await storage.createCountryParty(data);
    res.status(201).json(party);
  } catch (error: any) {
    console.error("Error creating country party:", error);
    if (error.name === 'ZodError') {
      return res.status(400).json({ message: "Invalid data format", errors: error.errors });
    }
    res.status(500).json({ message: "Failed to create country party" });
  }
}

// Get specific country party
export async function getParty(req: any, res: Response) {
  try {
    const { id } = req.params;
    const party = await storage.getCountryPartyById(id);
    
    if (!party) {
      return res.status(404).json({ message: "Country party not found" });
    }
    
    res.json(party);
  } catch (error: any) {
    console.error("Error fetching country party:", error);
    res.status(500).json({ message: "Failed to fetch country party" });
  }
}

// Update country party
export async function updateParty(req: any, res: Response) {
  try {
    const { id } = req.params;
    const updates = insertCountryPartySchema.partial().parse(req.body);
    
    const party = await storage.updateCountryParty(id, updates);
    res.json(party);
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

// Delete country party
export async function deleteParty(req: any, res: Response) {
  try {
    const { id } = req.params;
    await storage.deleteCountryParty(id);
    res.status(204).send();
  } catch (error: any) {
    console.error("Error deleting country party:", error);
    res.status(500).json({ message: "Failed to delete country party" });
  }
}

// Country Party Contacts Routes
// Get contacts for a party
export async function listContacts(req: any, res: Response) {
  try {
    const { partyId } = req.params;
    const contacts = await storage.getCountryPartyContacts(partyId);
    res.json(contacts);
  } catch (error: any) {
    console.error("Error fetching party contacts:", error);
    res.status(500).json({ message: "Failed to fetch party contacts" });
  }
}

// Create new party contact
export async function createContact(req: any, res: Response) {
  try {
    const { partyId } = req.params;
    const data = insertCountryPartyContactSchema.parse({
      ...req.body,
      partyId
    });
    
    const contact = await storage.createCountryPartyContact(data);
    res.status(201).json(contact);
  } catch (error: any) {
    console.error("Error creating party contact:", error);
    if (error.name === 'ZodError') {
      return res.status(400).json({ message: "Invalid data format", errors: error.errors });
    }
    res.status(500).json({ message: "Failed to create party contact" });
  }
}

// Update party contact
export async function updateContact(req: any, res: Response) {
  try {
    const { id } = req.params;
    const updates = insertCountryPartyContactSchema.partial().parse(req.body);
    
    const contact = await storage.updateCountryPartyContact(id, updates);
    res.json(contact);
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

// Delete party contact
export async function deleteContact(req: any, res: Response) {
  try {
    const { id } = req.params;
    await storage.deleteCountryPartyContact(id);
    res.status(204).send();
  } catch (error: any) {
    console.error("Error deleting party contact:", error);
    res.status(500).json({ message: "Failed to delete party contact" });
  }
}

// Country Advisor Fees Routes (for tax advisors only)
// Get fees for a tax advisor party
export async function listFees(req: any, res: Response) {
  try {
    const { partyId } = req.params;
    const fees = await storage.getCountryAdvisorFees(partyId);
    res.json(fees);
  } catch (error: any) {
    console.error("Error fetching advisor fees:", error);
    res.status(500).json({ message: "Failed to fetch advisor fees" });
  }
}

// Create new advisor fee
export async function createFee(req: any, res: Response) {
  try {
    const { partyId } = req.params;
    const data = insertCountryAdvisorFeeSchema.parse({
      ...req.body,
      partyId
    });
    
    const fee = await storage.createCountryAdvisorFee(data);
    res.status(201).json(fee);
  } catch (error: any) {
    console.error("Error creating advisor fee:", error);
    if (error.name === 'ZodError') {
      return res.status(400).json({ message: "Invalid data format", errors: error.errors });
    }
    res.status(500).json({ message: "Failed to create advisor fee" });
  }
}

// Update advisor fee
export async function updateFee(req: any, res: Response) {
  try {
    const { id } = req.params;
    const updates = insertCountryAdvisorFeeSchema.partial().parse(req.body);
    
    const fee = await storage.updateCountryAdvisorFee(id, updates);
    res.json(fee);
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

// Delete advisor fee
export async function deleteFee(req: any, res: Response) {
  try {
    const { id } = req.params;
    await storage.deleteCountryAdvisorFee(id);
    res.status(204).send();
  } catch (error: any) {
    console.error("Error deleting advisor fee:", error);
    res.status(500).json({ message: "Failed to delete advisor fee" });
  }
}
