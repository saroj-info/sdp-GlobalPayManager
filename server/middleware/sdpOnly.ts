import { sendError } from "../lib/result";
/** SDP staff only. */
// Contract Billing Lines — SDP internal only
export const sdpOnlyMiddleware = (req: any, res: any, next: any) => {
  const userType = req.user?.userType;
  const sdpRole = req.user?.sdpRole;
  if (userType !== 'sdp_internal' || (sdpRole !== 'sdp_super_admin' && sdpRole !== 'sdp_admin' && sdpRole !== 'sdp_agent')) {
    return sendError(res, 403, { message: "Access denied. SDP internal users only." });
  }
  next();
};
