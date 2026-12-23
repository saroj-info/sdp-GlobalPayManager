/** Which businesses may manage a payslip. */
import { storage } from "../../storage";
import { businessEntitiesService } from "../businessEntities";

// A business user may manage a payslip only when its own legal entity issued it.
export const businessOwnsPayslip = async (userId: string, payslip: { businessEntityId?: string | null; businessId: string }) => {
  if (!payslip.businessEntityId) return false;
  const business = await storage.getPrimaryBusinessForUser(userId);
  if (!business || business.id !== payslip.businessId) return false;
  const entity = await businessEntitiesService.getEntityById(payslip.businessEntityId);
  return !!entity && entity.businessId === business.id;
};
