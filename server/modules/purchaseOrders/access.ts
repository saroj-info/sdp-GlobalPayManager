/** Who may use a purchase order. */
import { resolveContractViewer, viewerAllows, type ContractAccess } from "../../lib/access";
import { storage } from "../../storage";

// Purchase Orders routes
// Same rule as guardContract, for routes whose contract is not `:id`.
export const contractAllows = async (req: any, contractId: string, access: ContractAccess): Promise<boolean> => {
  const contract = await storage.getContractById(contractId);
  return !!contract && viewerAllows(await resolveContractViewer(req.user, contract as any), access);
};
