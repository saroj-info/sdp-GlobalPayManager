/** Countries, their parties, contacts, adviser fees and documents. */
import { and, eq, inArray } from "drizzle-orm";
import {
  countries,
  countryAdvisorFees,
  countryDocuments,
  countryParties,
  countryPartyContacts,
  type Country,
  type InsertCountry,
  type InsertCountryAdvisorFeeType,
  type InsertCountryDocumentType,
  type InsertCountryPartyContactType,
  type InsertCountryPartyType,
  type SelectCountryAdvisorFeeType,
  type SelectCountryDocumentType,
  type SelectCountryPartyContactType,
  type SelectCountryPartyType,
} from "@shared/schema";
import { db } from "../db";

// Country operations
export async function getAllCountries(): Promise<Country[]> {
  return await db.select().from(countries).where(eq(countries.isActive, true));
}

export async function getCountriesByIds(ids: string[]): Promise<Country[]> {
  if (ids.length === 0) return [];
  return await db.select().from(countries).where(inArray(countries.id, ids));
}

export async function initializeCountries(): Promise<void> {
  const defaultCountries: InsertCountry[] = [
    { id: 'au', name: 'Australia', code: 'AU', companyName: 'SDP AU Pty Ltd', currency: 'AUD' },
    { id: 'nz', name: 'New Zealand', code: 'NZ', companyName: 'SDP NZ Limited', currency: 'NZD' },
    { id: 'us', name: 'United States', code: 'US', companyName: 'SDP US LLC', currency: 'USD' },
    { id: 'uk', name: 'United Kingdom', code: 'GB', companyName: 'SDP UK Ltd', currency: 'GBP' },
    { id: 'sg', name: 'Singapore', code: 'SG', companyName: 'SDP SG Pte Ltd', currency: 'SGD' },
    { id: 'ie', name: 'Ireland', code: 'IE', companyName: 'SDP IE Ltd', currency: 'EUR' },
    { id: 'in', name: 'India', code: 'IN', companyName: 'SDP IN Pvt Ltd', currency: 'INR' },
    { id: 'ph', name: 'Philippines', code: 'PH', companyName: 'SDP PH Inc', currency: 'PHP' },
    { id: 'ca', name: 'Canada', code: 'CA', companyName: 'SDP CA Corp', currency: 'CAD' },
    { id: 'jp', name: 'Japan', code: 'JP', companyName: 'SDP JP KK', currency: 'JPY' },
  ];

  for (const country of defaultCountries) {
    await db.insert(countries).values(country).onConflictDoNothing();
  }
}

// Admin country operations for super admin
export async function getAllCountriesAdmin(): Promise<Country[]> {
  return await db.select().from(countries); // includes all countries, active and inactive
}

export async function getCountryById(id: string): Promise<Country | undefined> {
  const [country] = await db.select().from(countries).where(eq(countries.id, id));
  return country;
}

export async function createCountry(data: InsertCountry): Promise<Country> {
  const [country] = await db.insert(countries).values({
    ...data,
    isActive: true, // ensure new countries are active by default
    createdAt: new Date(),
    updatedAt: new Date(),
  }).returning();
  return country;
}

export async function updateCountry(id: string, data: Partial<InsertCountry>): Promise<Country> {
  const [country] = await db
    .update(countries)
    .set({
      ...data,
      updatedAt: new Date(),
    })
    .where(eq(countries.id, id))
    .returning();
  
  if (!country) {
    throw new Error(`Country with id ${id} not found`);
  }
  
  return country;
}

export async function deleteCountry(id: string): Promise<void> {
  // Soft delete - set isActive to false
  const [country] = await db
    .update(countries)
    .set({
      isActive: false,
      updatedAt: new Date(),
    })
    .where(eq(countries.id, id))
    .returning();
  
  if (!country) {
    throw new Error(`Country with id ${id} not found`);
  }
}

export async function activateCountry(id: string): Promise<Country> {
  const [country] = await db
    .update(countries)
    .set({
      isActive: true,
      updatedAt: new Date(),
    })
    .where(eq(countries.id, id))
    .returning();
  
  if (!country) {
    throw new Error(`Country with id ${id} not found`);
  }
  
  return country;
}

// Country Entity Management operations
// Country parties (shareholders, directors, tax advisors)
export async function getCountryParties(countryId: string): Promise<SelectCountryPartyType[]> {
  return await db.select().from(countryParties).where(eq(countryParties.countryId, countryId));
}

export async function getCountryPartiesByType(countryId: string, type: 'shareholder' | 'director' | 'tax_advisor'): Promise<SelectCountryPartyType[]> {
  return await db.select().from(countryParties).where(
    and(eq(countryParties.countryId, countryId), eq(countryParties.type, type))
  );
}

export async function getCountryPartyById(id: string): Promise<SelectCountryPartyType | undefined> {
  const [party] = await db.select().from(countryParties).where(eq(countryParties.id, id));
  return party;
}

export async function createCountryParty(party: InsertCountryPartyType): Promise<SelectCountryPartyType> {
  const [newParty] = await db.insert(countryParties).values({
    ...party,
    createdAt: new Date(),
    updatedAt: new Date(),
  }).returning();
  return newParty;
}

export async function updateCountryParty(id: string, updates: Partial<InsertCountryPartyType>): Promise<SelectCountryPartyType> {
  const [party] = await db
    .update(countryParties)
    .set({
      ...updates,
      updatedAt: new Date(),
    })
    .where(eq(countryParties.id, id))
    .returning();
  
  if (!party) {
    throw new Error(`Country party with id ${id} not found`);
  }
  
  return party;
}

export async function deleteCountryParty(id: string): Promise<void> {
  await db.delete(countryParties).where(eq(countryParties.id, id));
}

// Country party contacts
export async function getCountryPartyContacts(partyId: string): Promise<SelectCountryPartyContactType[]> {
  return await db.select().from(countryPartyContacts).where(eq(countryPartyContacts.partyId, partyId));
}

export async function getCountryPartyContactById(id: string): Promise<SelectCountryPartyContactType | undefined> {
  const [contact] = await db.select().from(countryPartyContacts).where(eq(countryPartyContacts.id, id));
  return contact;
}

export async function createCountryPartyContact(contact: InsertCountryPartyContactType): Promise<SelectCountryPartyContactType> {
  const [newContact] = await db.insert(countryPartyContacts).values({
    ...contact,
    createdAt: new Date(),
    updatedAt: new Date(),
  }).returning();
  return newContact;
}

export async function updateCountryPartyContact(id: string, updates: Partial<InsertCountryPartyContactType>): Promise<SelectCountryPartyContactType> {
  const [contact] = await db
    .update(countryPartyContacts)
    .set({
      ...updates,
      updatedAt: new Date(),
    })
    .where(eq(countryPartyContacts.id, id))
    .returning();
  
  if (!contact) {
    throw new Error(`Country party contact with id ${id} not found`);
  }
  
  return contact;
}

export async function deleteCountryPartyContact(id: string): Promise<void> {
  await db.delete(countryPartyContacts).where(eq(countryPartyContacts.id, id));
}

// Country advisor fees
export async function getCountryAdvisorFees(partyId: string): Promise<SelectCountryAdvisorFeeType[]> {
  return await db.select().from(countryAdvisorFees).where(eq(countryAdvisorFees.partyId, partyId));
}

export async function getCountryAdvisorFeeById(id: string): Promise<SelectCountryAdvisorFeeType | undefined> {
  const [fee] = await db.select().from(countryAdvisorFees).where(eq(countryAdvisorFees.id, id));
  return fee;
}

export async function createCountryAdvisorFee(fee: InsertCountryAdvisorFeeType): Promise<SelectCountryAdvisorFeeType> {
  const [newFee] = await db.insert(countryAdvisorFees).values({
    ...fee,
    createdAt: new Date(),
    updatedAt: new Date(),
  }).returning();
  return newFee;
}

export async function updateCountryAdvisorFee(id: string, updates: Partial<InsertCountryAdvisorFeeType>): Promise<SelectCountryAdvisorFeeType> {
  const [fee] = await db
    .update(countryAdvisorFees)
    .set({
      ...updates,
      updatedAt: new Date(),
    })
    .where(eq(countryAdvisorFees.id, id))
    .returning();
  
  if (!fee) {
    throw new Error(`Country advisor fee with id ${id} not found`);
  }
  
  return fee;
}

export async function deleteCountryAdvisorFee(id: string): Promise<void> {
  await db.delete(countryAdvisorFees).where(eq(countryAdvisorFees.id, id));
}

// Country documents
export async function getCountryDocuments(countryId: string): Promise<SelectCountryDocumentType[]> {
  return await db.select().from(countryDocuments).where(eq(countryDocuments.countryId, countryId));
}

export async function getCountryDocumentsByCategory(countryId: string, category: string): Promise<SelectCountryDocumentType[]> {
  return await db.select().from(countryDocuments).where(
    and(eq(countryDocuments.countryId, countryId), eq(countryDocuments.category, category))
  );
}

export async function getCountryDocumentById(id: string): Promise<SelectCountryDocumentType | undefined> {
  const [document] = await db.select().from(countryDocuments).where(eq(countryDocuments.id, id));
  return document;
}

export async function createCountryDocument(document: InsertCountryDocumentType): Promise<SelectCountryDocumentType> {
  const [newDocument] = await db.insert(countryDocuments).values({
    ...document,
  } as any).returning();
  return newDocument;
}

export async function deleteCountryDocument(id: string): Promise<void> {
  await db.delete(countryDocuments).where(eq(countryDocuments.id, id));
}

// Country with complete entity information
export async function getCountryWithParties(countryId: string): Promise<Country & {
  parties: (SelectCountryPartyType & {
    contacts: SelectCountryPartyContactType[];
    fees: SelectCountryAdvisorFeeType[];
  })[];
  documents: SelectCountryDocumentType[];
} | undefined> {
  // Get country
  const country = await getCountryById(countryId);
  if (!country) {
    return undefined;
  }

  // Get all parties for this country
  const parties = await getCountryParties(countryId);
  
  // Get contacts and fees for each party
  const partiesWithDetails = await Promise.all(
    parties.map(async (party) => {
      const contacts = await getCountryPartyContacts(party.id);
      const fees = party.type === 'tax_advisor' ? await getCountryAdvisorFees(party.id) : [];
      
      return {
        ...party,
        contacts,
        fees,
      };
    })
  );

  // Get documents
  const documents = await getCountryDocuments(countryId);

  return {
    ...country,
    parties: partiesWithDetails,
    documents,
  };
}

// Country entity notes
export async function updateCountryNotes(countryId: string, notes: string): Promise<Country> {
  const [country] = await db
    .update(countries)
    .set({
      entityNotes: notes,
      updatedAt: new Date(),
    })
    .where(eq(countries.id, countryId))
    .returning();
  
  if (!country) {
    throw new Error(`Country with id ${countryId} not found`);
  }
  
  return country;
}

export async function getCountries(): Promise<Country[]> {
  return await db.select().from(countries);
}
