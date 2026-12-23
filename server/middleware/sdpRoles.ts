/** The two role checks most SDP routes use. Both need authMiddleware before them. */
import { requireSdpRole } from "./jwtAuth";

/** Any SDP user, support agents included. */
export const sdpStaff = requireSdpRole(["sdp_super_admin", "sdp_admin", "sdp_agent"]);

/** SDP super admins and admins. */
export const sdpAdmins = requireSdpRole(["sdp_super_admin", "sdp_admin"]);
