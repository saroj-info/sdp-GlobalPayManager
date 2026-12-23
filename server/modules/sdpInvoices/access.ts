/** Which invoices, businesses and purchase orders an SDP user may bill. */
import { sdpBillableBusinessIds } from "../../lib/access";
import { storage } from "../../storage";

// Keeps the SDP invoices an agent may see: billed to an assigned business or
// its host client, or raised by an assigned business. Admins: all.
export const filterSdpInvoices = async <T extends { toBusinessId: string; fromBusinessId?: string | null }>(req: any, rows: T[]): Promise<T[]> => {
  const billable = await sdpBillableBusinessIds(req.user);
  return billable ? rows.filter((r) => billable.has(r.toBusinessId) || (!!r.fromBusinessId && billable.has(r.fromBusinessId))) : rows;
};

export const canBillBusiness = async (req: any, businessId: string): Promise<boolean> => {
  const billable = await sdpBillableBusinessIds(req.user);
  return !billable || billable.has(businessId);
};

// A purchase order may be put on an invoice only when its contract is the billed business's (or its host client's).
export const poMatchesBusiness = async (purchaseOrderId: string, toBusinessId: string): Promise<boolean> => {
  const po = await storage.getPurchaseOrderById(purchaseOrderId);
  const contract = po ? await storage.getContractById(po.contractId) : undefined;
  return !!contract && (contract.businessId === toBusinessId || contract.customerBusinessId === toBusinessId);
};
