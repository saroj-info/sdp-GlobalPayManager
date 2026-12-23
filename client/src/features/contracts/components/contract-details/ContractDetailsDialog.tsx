import { FileText } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { NegotiatedRateCheckerPanel } from "@/features/awards/components/NegotiatedRateCheckerPanel";
import {
  ContractBillingTermsPanel,
} from "@/features/contracts/components/contract-details/ContractBillingTermsPanel";
import {
  ContractChangeHistoryPanel,
} from "@/features/contracts/components/contract-details/ContractChangeHistoryPanel";
import {
  ContractLineageSection,
} from "@/features/contracts/components/contract-details/ContractLineageSection";
import { SdpBillingLinesPanel } from "@/features/contracts/components/contract-details/SdpBillingLinesPanel";
import { SdpRemunerationPanel } from "@/features/contracts/components/contract-details/SdpRemunerationPanel";
import { ContractStatusBadge } from "@/features/contracts/components/contracts-page/ContractStatusBadge";
import { EMPLOYER_TYPE_LABEL, normaliseEmployerType } from "@shared/employerEntity";
import type { ContractsPageState } from "@/features/contracts/hooks/useContractsPage";
import { ContractActionsBar } from "./ContractActionsBar";
import { ContractTermsSection } from "./ContractTermsSection";

/** One contract: terms, lines, history and actions. */
export function ContractDetailsDialog({ page }: { page: ContractsPageState }) {
  const {
    showContractDetails, setShowContractDetails, selectedContract, user, allContracts,
    setSelectedContract,
  } = page;

  return (
    <Dialog open={showContractDetails} onOpenChange={setShowContractDetails}>
      <DialogContent className="max-w-3xl max-h-[92vh] overflow-y-auto overflow-x-hidden">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <FileText className="h-5 w-5" />
            Contract Summary
          </DialogTitle>
        </DialogHeader>
    
        {selectedContract && (
          <div className="space-y-6">
            {/* Main Contract Info */}
            <div className="text-center space-y-2">
              <h3 className="text-xl font-semibold">
                {selectedContract.contractName || selectedContract.customRoleTitle || selectedContract.roleTitle?.title || 'Contract Role'}
              </h3>
              {selectedContract.worker && (
                <p className="text-lg text-muted-foreground">
                  {selectedContract.worker.firstName} {selectedContract.worker.lastName} ({selectedContract.worker.email})
                </p>
              )}
              <ContractStatusBadge contract={selectedContract} />
            </div>

            {/* Key Details Grid */}
            <div className="grid grid-cols-2 gap-4 p-4 bg-secondary-50 rounded-lg">
              <div className="text-center">
                <p className="text-sm text-muted-foreground">Employment Type</p>
                <p className="font-semibold">{selectedContract.employmentType?.replace(/_/g, ' ').replace(/\b\w/g, (l: string) => l.toUpperCase())}</p>
              </div>
              <div className="text-center">
                <p className="text-sm text-muted-foreground">Country</p>
                <p className="font-semibold">{selectedContract.country?.name}</p>
              </div>
              <div className="text-center" data-testid="detail-contract-employer">
                <p className="text-sm text-muted-foreground">Employer</p>
                <p className="font-semibold">
                  {(selectedContract as any).employer?.name || (selectedContract as any).country?.companyName || '—'}
                </p>
                <p className="text-xs text-muted-foreground">
                  {EMPLOYER_TYPE_LABEL[normaliseEmployerType((selectedContract as any).employerType)]}
                </p>
              </div>
              {/* Rate is the worker's pay rate — hide it from the worker themselves and the host client */}
              {(user as any)?.userType !== 'worker' && (selectedContract as any)?.viewerRole !== 'host_client' && (
                <div className="text-center">
                  <p className="text-sm text-muted-foreground">Rate</p>
                  <p className="font-semibold">
                    {selectedContract.rateType === 'annual'
                      ? `${selectedContract.currency} ${selectedContract.totalPackageValue || selectedContract.rate} / year (CTC)`
                      : `${selectedContract.currency} ${selectedContract.rate} / ${selectedContract.rateType}`}
                  </p>
                </div>
              )}
              <div className="text-center">
                <p className="text-sm text-muted-foreground">Duration</p>
                <p className="font-semibold">
                  {new Date(selectedContract.startDate).toLocaleDateString()} - {selectedContract.endDate ? new Date(selectedContract.endDate).toLocaleDateString() : 'Ongoing'}
                </p>
              </div>
              {selectedContract.business?.name && (
                <div className="text-center">
                  <p className="text-sm text-muted-foreground">Business</p>
                  <p className="font-semibold">{selectedContract.business.name}</p>
                </div>
              )}
              {selectedContract.isForClient && (selectedContract as any).customerBusinessName && (
                <div className="text-center">
                  <p className="text-sm text-muted-foreground">Host Client</p>
                  <p className="font-semibold">{(selectedContract as any).customerBusinessName}</p>
                </div>
              )}
            </div>

            {/* Renewal lineage: "Renewal of …" / "Renewed as …" */}
            <ContractLineageSection
              contract={selectedContract}
              findOnPage={(id) => allContracts.find((c: any) => c.id === id)}
              onSelect={(row) => setSelectedContract(row)}
            />

            {/* Comprehensive details — visible to all roles */}
            <ContractTermsSection page={page} selectedContract={selectedContract} />

            {/* SDP Remuneration Lines Panel — SDP internal only */}
            {((user as any)?.userType === 'sdp_internal' || (user as any)?.userType === 'sdp_super_admin') && (
              <SdpRemunerationPanel contract={selectedContract} />
            )}

            {/* SDP Billing Lines Panel — SDP internal only */}
            {((user as any)?.userType === 'sdp_internal' || (user as any)?.userType === 'sdp_super_admin') && (
              <SdpBillingLinesPanel contractId={selectedContract.id} isForClient={!!selectedContract.isForClient} />
            )}

            {/* Australian Modern Award / EBA & Negotiated Rate Compliance Checker */}
            {(user as any)?.featureFlags?.auAwardsEnabled === true &&
              (user as any)?.userType !== 'worker' &&
              (selectedContract as any)?.viewerRole !== 'host_client' &&
              String(selectedContract.countryId || '').toLowerCase() === 'au' && (
                <NegotiatedRateCheckerPanel
                  contractId={selectedContract.id}
                  isSdpAdmin={
                    (user as any)?.sdpRole === 'sdp_super_admin' ||
                    (user as any)?.sdpRole === 'sdp_admin'
                  }
                />
              )}

            {/* SDP Billing Terms acceptance — SDP and the employing business */}
            {(user as any)?.userType !== 'worker' && (selectedContract as any)?.viewerRole !== 'host_client' && (
              <ContractBillingTermsPanel
                contractId={selectedContract.id}
                billingMode={(selectedContract as any).billingMode}
                isForClient={selectedContract.isForClient}
                businessId={selectedContract.businessId}
                businessName={(selectedContract as any).business?.name}
                countryId={(selectedContract as any).countryId ?? undefined}
                canAccept={(user as any)?.userType === 'sdp_internal' || ((user as any)?.userType === 'business_user' && (user as any)?.business?.id === selectedContract.businessId)}
                acceptMode={(user as any)?.userType === 'sdp_internal' ? 'sdp_offline' : 'in_app'}
              />
            )}

            {/* Contract Change History — SDP internal only */}
            {((user as any)?.userType === 'sdp_internal' || (user as any)?.userType === 'sdp_super_admin') && (
              <ContractChangeHistoryPanel contractId={selectedContract.id} />
            )}

            {/* Actions - Different for workers vs business users */}
            <ContractActionsBar page={page} selectedContract={selectedContract} />
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
