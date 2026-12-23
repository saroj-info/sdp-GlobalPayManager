/** Shareholders, directors and tax advisors of a country's entity, their contacts and fees. */
import {
  insertCountryAdvisorFeeSchema,
  insertCountryPartyContactSchema,
  insertCountryPartySchema,
} from "@shared/schema";
import { fail, ok, type Result } from "../../../lib/result";
import { storage } from "../../../storage";

// Country Parties Routes
// Get all parties for a country
export async function listParties({ params, query }: { params: Record<string, string>; query: any }): Promise<Result> {
  const { countryId } = params;
  const { type } = query;
  
  let parties;
  if (type && ['shareholder', 'director', 'tax_advisor'].includes(type)) {
    parties = await storage.getCountryPartiesByType(countryId, type as 'shareholder' | 'director' | 'tax_advisor');
  } else {
    parties = await storage.getCountryParties(countryId);
  }
  
  return ok(parties);
}

// Create new country party
export async function createParty({ params, body }: { params: Record<string, string>; body: any }): Promise<Result> {
  const { countryId } = params;
  const data = insertCountryPartySchema.parse({
    ...body,
    countryId
  });
  
  const party = await storage.createCountryParty(data);
  return ok(party, 201);
}

// Get specific country party
export async function getParty({ params }: { params: Record<string, string> }): Promise<Result> {
  const { id } = params;
  const party = await storage.getCountryPartyById(id);
  
  if (!party) {
    return fail(404, { message: "Country party not found" });
  }
  
  return ok(party);
}

// Update country party
export async function updateParty({ params, body }: { params: Record<string, string>; body: any }): Promise<Result> {
  const { id } = params;
  const updates = insertCountryPartySchema.partial().parse(body);
  
  const party = await storage.updateCountryParty(id, updates);
  return ok(party);
}

// Delete country party
export async function deleteParty({ params }: { params: Record<string, string> }): Promise<Result> {
  const { id } = params;
  await storage.deleteCountryParty(id);
  return ok(undefined, 204);
}

// Country Party Contacts Routes
// Get contacts for a party
export async function listContacts({ params }: { params: Record<string, string> }): Promise<Result> {
  const { partyId } = params;
  const contacts = await storage.getCountryPartyContacts(partyId);
  return ok(contacts);
}

// Create new party contact
export async function createContact({ params, body }: { params: Record<string, string>; body: any }): Promise<Result> {
  const { partyId } = params;
  const data = insertCountryPartyContactSchema.parse({
    ...body,
    partyId
  });
  
  const contact = await storage.createCountryPartyContact(data);
  return ok(contact, 201);
}

// Update party contact
export async function updateContact({ params, body }: { params: Record<string, string>; body: any }): Promise<Result> {
  const { id } = params;
  const updates = insertCountryPartyContactSchema.partial().parse(body);
  
  const contact = await storage.updateCountryPartyContact(id, updates);
  return ok(contact);
}

// Delete party contact
export async function deleteContact({ params }: { params: Record<string, string> }): Promise<Result> {
  const { id } = params;
  await storage.deleteCountryPartyContact(id);
  return ok(undefined, 204);
}

// Country Advisor Fees Routes (for tax advisors only)
// Get fees for a tax advisor party
export async function listFees({ params }: { params: Record<string, string> }): Promise<Result> {
  const { partyId } = params;
  const fees = await storage.getCountryAdvisorFees(partyId);
  return ok(fees);
}

// Create new advisor fee
export async function createFee({ params, body }: { params: Record<string, string>; body: any }): Promise<Result> {
  const { partyId } = params;
  const data = insertCountryAdvisorFeeSchema.parse({
    ...body,
    partyId
  });
  
  const fee = await storage.createCountryAdvisorFee(data);
  return ok(fee, 201);
}

// Update advisor fee
export async function updateFee({ params, body }: { params: Record<string, string>; body: any }): Promise<Result> {
  const { id } = params;
  const updates = insertCountryAdvisorFeeSchema.partial().parse(body);
  
  const fee = await storage.updateCountryAdvisorFee(id, updates);
  return ok(fee);
}

// Delete advisor fee
export async function deleteFee({ params }: { params: Record<string, string> }): Promise<Result> {
  const { id } = params;
  await storage.deleteCountryAdvisorFee(id);
  return ok(undefined, 204);
}
