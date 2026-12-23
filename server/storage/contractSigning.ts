/** Signing links, views and signatures of contracts. */
import { and, eq, inArray, isNotNull, isNull } from "drizzle-orm";
import { businesses, contracts, countries, roleTitles, type Contract } from "@shared/schema";
import { db } from "../db";
import {
  isSigningLinkLive,
  isSigningTokenShape,
  SIGNING_LINK_TTL_MS,
  storedSigningToken,
} from "../lib/signingToken";

// Contract signing methods
/** Undefined for an unknown, replaced or expired link. Never log the token. */
export async function getContractBySigningToken(token: string): Promise<Contract | undefined> {
  if (!isSigningTokenShape(token)) return undefined;
  const [contract] = await db
    .select()
    .from(contracts)
    .where(inArray(contracts.signingToken, [storedSigningToken(token), token]));
  return contract && isSigningLinkLive(contract) ? contract : undefined;
}

export async function updateContractSigningInfo(contractId: string, data: {
  signingToken: string; // raw; stored as a hash
  emailSentAt?: Date;
}): Promise<void> {
  await db
    .update(contracts)
    .set({
      signingToken: storedSigningToken(data.signingToken),
      signingTokenExpiresAt: new Date(Date.now() + SIGNING_LINK_TTL_MS),
      ...(data.emailSentAt ? { emailSentAt: data.emailSentAt } : {}),
      updatedAt: new Date()
    })
    .where(eq(contracts.id, contractId));
}

export async function recordContractView(contractId: string, data: {
  ipAddress: string;
  location: string;
  userAgent: string;
}): Promise<void> {
  await db
    .update(contracts)
    .set({
      emailViewedAt: new Date(),
      signingIpAddress: data.ipAddress,
      signingLocation: data.location,
      signingUserAgent: data.userAgent,
      updatedAt: new Date()
    })
    .where(eq(contracts.id, contractId));
}

export async function signContract(contractId: string, data: {
  signature: string;
  ipAddress: string;
  location: string;
  userAgent: string;
}): Promise<void> {
  await db
    .update(contracts)
    .set({
      signedAt: new Date(),
      signatureText: data.signature,
      signingIpAddress: data.ipAddress,
      signingLocation: data.location,
      signingUserAgent: data.userAgent,
      status: 'active', // Change status to active when signed
      updatedAt: new Date()
    })
    // First record wins: never overwrite an acknowledgment recorded on the worker's behalf.
    .where(and(eq(contracts.id, contractId), isNull(contracts.signedAt)));
}

export async function getPendingSignatureContracts(workerId: string): Promise<Contract[]> {
  const pendingContracts = await db
    .select()
    .from(contracts)
    .where(and(
      eq(contracts.workerId, workerId),
      isNotNull(contracts.emailSentAt), // Email was sent
      isNull(contracts.signedAt) // Not yet signed
    ))
    .leftJoin(businesses, eq(contracts.businessId, businesses.id))
    .leftJoin(roleTitles, eq(contracts.roleTitleId, roleTitles.id))
    .leftJoin(countries, eq(contracts.countryId, countries.id));

  return pendingContracts.map(row => ({
    ...row.contracts,
    business: row.businesses,
    roleTitle: row.role_titles,
    country: row.countries
  }));
}
