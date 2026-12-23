import { Building2, ClipboardCheck, RefreshCw } from "lucide-react";
import { describeLinkedContract, confirmationPillClass } from "@/features/contracts/lib/contractsPage";
import {
  type HostClientConfirmationStatus,
  HOST_CLIENT_CONFIRMATION_LABELS,
} from "@shared/contractLifecycle";
import { EMPLOYER_TYPE_BADGE } from "@shared/employerEntity";

/** Renewal links and the host client confirmation as small pills (card header and list status cell). */
export function ContractLifecyclePills({ contract, userType }: { contract: any; userType?: string }) {
  const status = contract?.hostClientConfirmationStatus as HostClientConfirmationStatus | null | undefined;
  const renewals: any[] = Array.isArray(contract?.renewals) ? contract.renewals : [];
  const renewedFrom = contract?.renewedFrom;
  const showConfirmation = !!status && !!contract?.isForClient && userType !== 'worker';
  const isAcknowledgment = contract?.signingMode === 'acknowledgment';
  // Business-owned entity (SaaS): the business employs the worker, not SDP.
  const isOwnEntity = contract?.employerType === 'business_entity';
  if (!showConfirmation && !renewedFrom && renewals.length === 0 && !isAcknowledgment && !isOwnEntity) return null;
  return (
    <>
      {isOwnEntity && (
        <span
          className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-full px-2 py-0.5"
          title={`Employed by the business's own entity${contract?.employer?.name ? `: ${contract.employer.name}` : ''} (SDP provides the platform)`}
          data-testid={`pill-own-entity-${contract.id}`}
        >
          <Building2 className="h-3 w-3" />{EMPLOYER_TYPE_BADGE.business_entity}
        </span>
      )}
      {isAcknowledgment && (
        <span
          className="inline-flex items-center gap-1 text-[11px] font-medium text-secondary-700 bg-secondary-100 border border-secondary-200 rounded-full px-2 py-0.5"
          title="Signed outside the platform — the worker acknowledges a summary of the key terms; no generated document"
          data-testid={`pill-signed-outside-${contract.id}`}
        >
          <ClipboardCheck className="h-3 w-3" />Signed outside platform
        </span>
      )}
      {renewedFrom && (
        <span
          className="inline-flex items-center gap-1 text-[11px] font-medium text-blue-700 bg-blue-50 border border-blue-200 rounded-full px-2 py-0.5"
          title={`Renewal of ${describeLinkedContract(renewedFrom)}`}
          data-testid={`pill-renewal-of-${contract.id}`}
        >
          <RefreshCw className="h-3 w-3" />Renewal
        </span>
      )}
      {renewals.length > 0 && (
        <span
          className="inline-flex items-center gap-1 text-[11px] font-medium text-blue-700 bg-blue-50 border border-blue-200 rounded-full px-2 py-0.5"
          title={`Renewed as ${renewals.map(describeLinkedContract).join('; ')}`}
          data-testid={`pill-renewed-${contract.id}`}
        >
          <RefreshCw className="h-3 w-3" />Renewed
        </span>
      )}
      {showConfirmation && status && (
        <span
          className={`inline-flex items-center gap-1 text-[11px] font-medium border rounded-full px-2 py-0.5 ${confirmationPillClass[status]}`}
          data-testid={`pill-host-client-confirmation-${contract.id}`}
        >
          <ClipboardCheck className="h-3 w-3" />{HOST_CLIENT_CONFIRMATION_LABELS[status]}
        </span>
      )}
    </>
  );
}
