/** Businesses an SDP user may report on. */
import { sdpBillableBusinessIds } from "../../lib/access";

// Worker Profile routes for onboarding
// Agents: assigned businesses and their host clients. Admins: no limit.
export const reportBusinessIds = async (req: any): Promise<string[] | undefined> => {
  const ids = await sdpBillableBusinessIds(req.user);
  return ids ? Array.from(ids) : undefined;
};
