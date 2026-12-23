/** Labels, colours and switches of the contracts page. */
import { type HostClientConfirmationStatus } from "@shared/contractLifecycle";

// Triple-dot quick-actions menu beside "View Details" / "View" (renewal,
// extension, host client confirmation). Hidden for now (2026-10-15); set to
// true to show it again. The dialogs, pills, lineage rows and the details
// modal's confirmation panel stay available.
export const CONTRACT_QUICK_ACTIONS_ENABLED = true;

export const fmtDay = (d: string | Date | null | undefined) =>
  d ? new Date(d).toLocaleDateString('en-AU', { day: '2-digit', month: 'short', year: 'numeric' }) : '';

export const describeLinkedContract = (c: any) =>
  `${c?.contractName || c?.customRoleTitle || 'Contract'} (${fmtDay(c?.startDate)} – ${c?.endDate ? fmtDay(c.endDate) : 'Ongoing'})`;

export const confirmationPillClass: Record<HostClientConfirmationStatus, string> = {
  confirmed: 'text-green-700 bg-green-50 border-green-200',
  pending: 'text-amber-700 bg-amber-50 border-amber-200',
  declined: 'text-red-700 bg-red-50 border-red-200',
};

export const confirmationBadgeClass: Record<HostClientConfirmationStatus, string> = {
  confirmed: 'bg-green-100 text-green-800 hover:bg-green-100',
  pending: 'bg-amber-100 text-amber-800 hover:bg-amber-100',
  declined: 'bg-red-100 text-red-800 hover:bg-red-100',
};

// Who may see a contract's billing rate, and what to call it. Customer work: the
// client's rate, hidden from the worker. Internal work: what SDP charges the
// business, which only SDP sees (same as billing lines).
export function getBilledRateLabel(contract: { isForClient?: boolean | null }, userType?: string): 'Client' | 'Business' | null {
  if (contract.isForClient) return userType === 'worker' ? null : 'Client';
  return userType === 'sdp_internal' ? 'Business' : null;
}
