/** What a caller may read and write on a rate line. */
import { pick, RATE_LINE_FIELDS } from "../../../lib/fields";

// On internal work the client rate holds what SDP charges the business: SDP only.
export const hidesSdpCharge = (req: any, contract: any) => req.user?.userType !== 'sdp_internal' && !contract?.isForClient;

export const rateLineBody = (req: any, contract: any) => {
  const body: any = pick(req.body, RATE_LINE_FIELDS);
  for (const key of ['startDate', 'endDate']) if (key in body) body[key] = body[key] ? new Date(body[key]) : null;
  if (hidesSdpCharge(req, contract)) delete body.clientRate;
  return body;
};
