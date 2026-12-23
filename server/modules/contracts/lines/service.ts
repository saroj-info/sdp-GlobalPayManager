/** Rate, tier discount, billing and remuneration lines of a contract. */
import { withoutClientRate } from "../../../lib/access";
import { pick, RATE_LINE_FIELDS } from "../../../lib/fields";
import { fail, ok, type Result } from "../../../lib/result";
import { storage } from "../../../storage";
import { hidesSdpCharge, rateLineBody } from "./rateLineBody";

export async function listRateLines({ params, viewer: contractViewer }: { params: Record<string, string>; viewer: any }): Promise<Result> {
  const { id } = params;
  const contract = await storage.getContract(id);
  if (!contract) return fail(404, { message: "Contract not found" });
  const lines = await storage.getContractRateLines(id);
  // Only SDP and the employer see the billed rate, and on internal work (what SDP charges) only SDP.
  const viewer = contractViewer;
  const showClientRate = viewer === 'sdp' || (viewer === 'employer' && !!(contract as any).isForClient);
  return ok(showClientRate ? lines : lines.map(withoutClientRate));
}

export async function listTierDiscounts({ params, actor }: { params: Record<string, string>; actor: any }): Promise<Result> {
  const { id } = params;
  const contract = await storage.getContract(id);
  if (!contract) return fail(404, { message: "Contract not found" });
  // Ownership check (same rule as PUT /api/contracts/:id): non-SDP users
  // may only read tiers on their own business's contracts.
  if (actor?.userType !== 'sdp_internal') {
    const business = await storage.getPrimaryBusinessForUser(actor?.id);
    if (!business || contract.businessId !== business.id) {
      return fail(403, { message: "Unauthorized" });
    }
  }
  const rows = await storage.getContractTierDiscounts(id);
  return ok(rows);
}

export async function createRateLine({ params, actor, body }: { params: Record<string, string>; actor: any; body: any }): Promise<Result> {
  const { id } = params;
  const contract = await storage.getContract(id);
  if (!contract) return fail(404, { message: "Contract not found" });
  const line = await storage.createContractRateLine({ ...rateLineBody(actor, body, contract), contractId: id } as any);
  return ok(line, 201);
}

export async function replaceRateLines({ params, body, actor }: { params: Record<string, string>; body: any; actor: any }): Promise<Result> {
  const { id } = params;
  const contract = await storage.getContract(id);
  if (!contract) return fail(404, { message: "Contract not found" });
  const emptyToNull = (v: any) => (v === '' || v === undefined ? null : v);
  const lines = (body.lines || [])
    .filter((l: any) => l && l.projectName && l.rate !== '' && l.rate != null)
    .map((l: any, i: number) => ({
      ...pick(l, RATE_LINE_FIELDS),
      contractId: id,
      sortOrder: i,
      rate: String(l.rate),
      clientRate: emptyToNull(l.clientRate),
      projectCode: emptyToNull(l.projectCode),
      startDate: l.startDate ? new Date(l.startDate) : null,
      endDate: l.endDate ? new Date(l.endDate) : null,
      notes: emptyToNull(l.notes),
    }));
  // On internal work the client rate is SDP's charge, which the business never
  // sees: keep the stored value when the business saves its rates.
  if (hidesSdpCharge(actor, contract)) {
    const before = await storage.getContractRateLines(id);
    for (const line of lines) {
      const old = before.find((b) => b.projectName === line.projectName && (b.projectCode ?? null) === line.projectCode);
      line.clientRate = old?.clientRate ?? null;
    }
  }
  const saved = await storage.replaceContractRateLines(id, lines);
  return ok(hidesSdpCharge(actor, contract) ? saved.map(withoutClientRate) : saved);
}

export async function updateRateLine({ params, actor, body, contract }: { params: Record<string, string>; actor: any; body: any; contract: any }): Promise<Result> {
  const { id, lineId } = params;
  const lines = await storage.getContractRateLines(id);
  if (!lines.some((l) => l.id === lineId)) return fail(404, { message: "Rate line not found on this contract" });
  const line = await storage.updateContractRateLine(lineId, rateLineBody(actor, body, contract) as any);
  return ok(hidesSdpCharge(actor, contract) ? withoutClientRate(line) : line);
}

export async function deleteRateLine({ params }: { params: Record<string, string> }): Promise<Result> {
  const { id, lineId } = params;
  const lines = await storage.getContractRateLines(id);
  if (!lines.some((l) => l.id === lineId)) return fail(404, { message: "Rate line not found on this contract" });
  await storage.deleteContractRateLine(lineId);
  return ok({ success: true });
}

export async function listBillingLines({ params }: { params: Record<string, string> }): Promise<Result> {
  const { id } = params;
  const contract = await storage.getContract(id);
  if (!contract) return fail(404, { message: "Contract not found" });
  const lines = await storage.getContractBillingLines(id);
  return ok(lines);
}

export async function createBillingLine({ params, body }: { params: Record<string, string>; body: any }): Promise<Result> {
  const { id } = params;
  const contract = await storage.getContract(id);
  if (!contract) return fail(404, { message: "Contract not found" });

  const { description, lineType, rate, amount, currency, frequency, paidBy, isActive, sortOrder, notes } = body;
  if (!description || !description.trim()) {
    return fail(400, { message: "Description is required" });
  }
  if (!lineType) {
    return fail(400, { message: "Line type is required" });
  }
  // `paidBy === 'host_client'` only makes sense when the contract is for a host client
  if (paidBy === 'host_client' && !(contract as any).isForClient) {
    return fail(400, { message: "Cannot bill the host client on a contract that isn't for a client" });
  }

  const line = await storage.createContractBillingLine({
    contractId: id,
    description: description.trim(),
    lineType,
    rate: (rate !== '' && rate !== null && rate !== undefined) ? String(rate) : null,
    amount: (amount !== '' && amount !== null && amount !== undefined) ? String(amount) : null,
    currency: currency || contract.currency,
    frequency: frequency || 'per_timesheet_period',
    paidBy: paidBy === 'host_client' ? 'host_client' : 'business',
    isActive: isActive ?? true,
    sortOrder: sortOrder ?? 0,
    notes: notes || null,
  });
  return ok(line, 201);
}

export async function replaceBillingLines({ params, body }: { params: Record<string, string>; body: any }): Promise<Result> {
  const { id } = params;
  const contract = await storage.getContract(id);
  if (!contract) return fail(404, { message: "Contract not found" });
  const lines = (body.lines || []).map((l: any, i: number) => ({ ...l, contractId: id, sortOrder: i }));
  const saved = await storage.replaceContractBillingLines(id, lines);
  return ok(saved);
}

export async function updateBillingLine({ params, body }: { params: Record<string, string>; body: any }): Promise<Result> {
  const { id: contractRouteId, lineId } = params;
  if (!(await storage.getContractBillingLines(contractRouteId)).some((l) => l.id === lineId)) {
    return fail(404, { message: "Line not found on this contract" });
  }
  const { id, contractId, createdAt, updatedAt, ...updates } = body;
  if (updates.paidBy === 'host_client') {
    const contract = await storage.getContract(contractRouteId);
    if (!contract || !(contract as any).isForClient) {
      return fail(400, { message: "Cannot bill the host client on a contract that isn't for a client" });
    }
  }
  const line = await storage.updateContractBillingLine(lineId, updates);
  return ok(line);
}

export async function deleteBillingLine({ params }: { params: Record<string, string> }): Promise<Result> {
  const { lineId } = params;
  if (!(await storage.getContractBillingLines(params.id)).some((l) => l.id === lineId)) {
    return fail(404, { message: "Line not found on this contract" });
  }
  await storage.deleteContractBillingLine(lineId);
  return ok({ success: true });
}

// Remuneration Lines — SDP internal management (individual CRUD)
export async function listRemunerationLines({ params }: { params: Record<string, string> }): Promise<Result> {
  const { id } = params;
  const lines = await storage.getRemunerationLinesByContractId(id);
  return ok(lines);
}

export async function createRemunerationLine({ params, body }: { params: Record<string, string>; body: any }): Promise<Result> {
  const { id } = params;
  const contract = await storage.getContract(id);
  if (!contract) return fail(404, { message: "Contract not found" });
  const line = await storage.createRemunerationLine({ ...body, contractId: id });
  return ok(line);
}

export async function updateRemunerationLine({ params, body }: { params: Record<string, string>; body: any }): Promise<Result> {
  const { lineId } = params;
  if (!(await storage.getRemunerationLinesByContractId(params.id)).some((l) => l.id === lineId)) {
    return fail(404, { message: "Line not found on this contract" });
  }
  const { id, contractId, createdAt, updatedAt, ...patch } = body;
  const line = await storage.updateRemunerationLine(lineId, patch);
  return ok(line);
}

export async function deleteRemunerationLine({ params }: { params: Record<string, string> }): Promise<Result> {
  const { lineId } = params;
  if (!(await storage.getRemunerationLinesByContractId(params.id)).some((l) => l.id === lineId)) {
    return fail(404, { message: "Line not found on this contract" });
  }
  await storage.deleteRemunerationLine(lineId);
  return ok({ success: true });
}
