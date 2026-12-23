/** Which businesses may decide a leave request. */
import { storage } from "../../storage";

// Returns true if the user owns a business that's either:
//  - the leave's employing business (leaveRequests.businessId), or
//  - the host-client business referenced by any contract for this worker
//    (contracts.customerBusinessId).
export const isBusinessAuthorizedForLeave = async (userId: string, leave: { workerId: string; businessId: string }) => {
  const business = await storage.getPrimaryBusinessForUser(userId);
  if (!business) return false;
  if (business.id === leave.businessId) return true;
  const workerContracts = await storage.getContractsByWorker(leave.workerId);
  return workerContracts.some((c: any) => c.customerBusinessId === business.id);
};
