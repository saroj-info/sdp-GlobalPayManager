import { Badge } from "@/components/ui/badge";
import {
  ContractRateLinesPanel,
} from "@/features/contracts/components/contract-details/ContractRateLinesPanel";
import {
  ContractTierDiscountsPanel,
} from "@/features/contracts/components/contract-details/ContractTierDiscountsPanel";
import {
  HostClientConfirmationPanel,
} from "@/features/contracts/components/contract-details/HostClientConfirmationPanel";
import { PeriodScheduleTable } from "@/features/contracts/components/period-schedule-table";
import { getBilledRateLabel } from "@/features/contracts/lib/contractsPage";
import { getSigningVocabulary } from "@shared/contractHelpers";
import { canUseContractActions, SIGNED_ON_BEHALF } from "@shared/contractLifecycle";
import { formatSummaryDate } from "@shared/contractSummary";
import { payFrequencyLabel } from "@shared/payPeriods";
import { type PeriodScheduleEntry, generatePeriodSchedule } from "@shared/timesheetPeriodCalculator";
import type { ContractsPageState } from "@/features/contracts/hooks/useContractsPage";

/** Configuration, compensation, schedule and text of one contract. */
export function ContractTermsSection({
  page,
  selectedContract,
}: {
  page: ContractsPageState;
  selectedContract: NonNullable<ContractsPageState["selectedContract"]>;
}) {
  const { user, openQuickAction } = page;

  return (
    <div className="space-y-4">
      {/* Contract Configuration */}
      <div className="border rounded-lg overflow-hidden">
        <div className="px-4 py-2 bg-secondary-50 border-b">
          <p className="text-xs font-semibold uppercase tracking-wide text-secondary-700">Contract Configuration</p>
        </div>
        <div className="grid grid-cols-2 md:grid-cols-3 gap-4 p-4 text-sm">
          {selectedContract.rateStructure && (
            <div>
              <p className="text-xs text-muted-foreground">Rate Structure</p>
              <p className="font-medium capitalize">{String(selectedContract.rateStructure).replace(/_/g, ' ')}</p>
            </div>
          )}
          {selectedContract.rateType && (
            <div>
              <p className="text-xs text-muted-foreground">Rate Type</p>
              <p className="font-medium capitalize">{selectedContract.rateType}</p>
            </div>
          )}
          {selectedContract.noticePeriodDays != null && (
            <div>
              <p className="text-xs text-muted-foreground">Notice Period</p>
              <p className="font-medium">{selectedContract.noticePeriodDays} days</p>
            </div>
          )}
          {selectedContract.requiresTimesheet !== undefined && (
            <div>
              <p className="text-xs text-muted-foreground">Timesheet Required</p>
              <p className="font-medium">
                {selectedContract.requiresTimesheet
                  ? `Yes${selectedContract.timesheetFrequency ? ` (${selectedContract.timesheetFrequency})` : ''}`
                  : 'No'}
              </p>
            </div>
          )}
          {selectedContract.requiresTimesheet && (
            <div>
              <p className="text-xs text-muted-foreground">Pay Frequency</p>
              <p className="font-medium" data-testid="detail-pay-frequency">
                {payFrequencyLabel(selectedContract.payFrequency) || 'Not set (one invoice per timesheet)'}
              </p>
            </div>
          )}
          {(selectedContract as any).timesheetCalculationMethod && (
            <div>
              <p className="text-xs text-muted-foreground">Period Calc Method</p>
              <p className="font-medium capitalize">{String((selectedContract as any).timesheetCalculationMethod).replace(/_/g, ' ')}</p>
            </div>
          )}
          {(selectedContract as any).firstTimesheetStartDate && (
            <div>
              <p className="text-xs text-muted-foreground">First Timesheet Start</p>
              <p className="font-medium">{new Date((selectedContract as any).firstTimesheetStartDate).toLocaleDateString()}</p>
            </div>
          )}
          {(selectedContract as any).timesheetApproverRole && (
            <div>
              <p className="text-xs text-muted-foreground">Timesheet Approver</p>
              <p className="font-medium capitalize">{String((selectedContract as any).timesheetApproverRole).replace(/_/g, ' ')}</p>
            </div>
          )}
          {selectedContract.paymentScheduleType && (
            <div>
              <p className="text-xs text-muted-foreground">Payment Schedule</p>
              <p className="font-medium">
                {selectedContract.paymentScheduleType === 'days_after'
                  ? `${selectedContract.paymentDaysAfterPeriod ?? ''} days after period`
                  : selectedContract.paymentScheduleType === 'fixed_day'
                  ? `Day ${selectedContract.paymentDay ?? ''} of period`
                  : String(selectedContract.paymentScheduleType).replace(/_/g, ' ')}
              </p>
            </div>
          )}
          {selectedContract.paymentDay && (
            <div>
              <p className="text-xs text-muted-foreground">Payment Day</p>
              <p className="font-medium">{selectedContract.paymentDay}</p>
            </div>
          )}
          {selectedContract.paymentHolidayRule != null && (
            <div>
              <p className="text-xs text-muted-foreground">Holiday Rule</p>
              <p className="font-medium">{selectedContract.paymentHolidayRule ? 'Use prior working day' : 'Pay on date'}</p>
            </div>
          )}
          {(selectedContract as any).contractorCompliance != null && (selectedContract.employmentType === 'contractor' || selectedContract.employmentType === 'gig_worker') && (
            <div>
              <p className="text-xs text-muted-foreground">SDP Compliance Review</p>
              <p className="font-medium">{(selectedContract as any).contractorCompliance ? 'Opted in' : 'Not opted in'}</p>
            </div>
          )}
          {(selectedContract as any).createdAt && (
            <div>
              <p className="text-xs text-muted-foreground">Created</p>
              <p className="font-medium">{new Date((selectedContract as any).createdAt).toLocaleDateString()}</p>
            </div>
          )}
          {(selectedContract as any).updatedAt && (selectedContract as any).updatedAt !== (selectedContract as any).createdAt && (
            <div>
              <p className="text-xs text-muted-foreground">Last Updated</p>
              <p className="font-medium">{new Date((selectedContract as any).updatedAt).toLocaleDateString()}</p>
            </div>
          )}
        </div>
      </div>

      {/* Pay & Billing */}
      {(() => {
        const isWorkerView = (user as any)?.userType === 'worker';
        const isHostClientView = (selectedContract as any)?.viewerRole === 'host_client';
        // Worker Rate (worker pay) — only SDP & employing business should see this
        const canSeeWorkerRate = !isWorkerView && !isHostClientView;
        // Client Billing Rate — SDP, employing business, AND host client (they're the one being billed).
        // On internal work the same column holds what SDP charges the business: SDP only.
        const billedRateLabel = getBilledRateLabel(selectedContract, (user as any)?.userType);
        const rateUnit = selectedContract.rateType === 'daily' ? 'day' : selectedContract.rateType === 'hourly' ? 'hour' : selectedContract.rateType;
        return (
      <div className="border rounded-lg overflow-hidden">
        <div className="px-4 py-2 bg-secondary-50 border-b">
          <p className="text-xs font-semibold uppercase tracking-wide text-secondary-700">Pay & Billing</p>
        </div>
        <div className="grid grid-cols-2 md:grid-cols-3 gap-4 p-4 text-sm">
          {/* Worker Rate — shown for SDP & employing business only */}
          {canSeeWorkerRate && selectedContract.rate && selectedContract.rateType && selectedContract.rateType !== 'annual' && (
            <div>
              <p className="text-xs text-muted-foreground">Worker {selectedContract.rateType === 'daily' ? 'Daily' : 'Hourly'} Rate</p>
              <p className="font-medium">{selectedContract.currency} {parseFloat(selectedContract.rate).toFixed(2)} / {rateUnit}</p>
            </div>
          )}
          {selectedContract.totalPackageValue && (
            <div>
              <p className="text-xs text-muted-foreground">Total Package (CTC)</p>
              <p className="font-medium">{selectedContract.currency} {parseFloat(selectedContract.totalPackageValue).toLocaleString()}</p>
            </div>
          )}
          {(selectedContract as any).billingMode && (
            <div>
              <p className="text-xs text-muted-foreground">Billing Mode</p>
              <p className="font-medium capitalize">{String((selectedContract as any).billingMode).replace(/_/g, ' ')}</p>
            </div>
          )}
          {(selectedContract as any).clientBillingType && (
            <div>
              <p className="text-xs text-muted-foreground">Client Billing Type</p>
              <p className="font-medium capitalize">{String((selectedContract as any).clientBillingType).replace(/_/g, ' ')}</p>
            </div>
          )}
          {/* Billing rate — see getBilledRateLabel for who sees it */}
          {billedRateLabel && (selectedContract as any).customerBillingRate && (
            <div>
              <p className="text-xs text-muted-foreground">{billedRateLabel} Billing Rate</p>
              <p className="font-medium">{(selectedContract as any).customerCurrency || selectedContract.currency} {parseFloat((selectedContract as any).customerBillingRate).toFixed(2)} / {(selectedContract as any).customerBillingRateType || 'hour'}</p>
            </div>
          )}
          {(selectedContract as any).fixedBillingAmount && (
            <div>
              <p className="text-xs text-muted-foreground">Fixed Billing</p>
              <p className="font-medium">{(selectedContract as any).customerCurrency || selectedContract.currency} {(selectedContract as any).fixedBillingAmount}{(selectedContract as any).fixedBillingFrequency ? ` / ${(selectedContract as any).fixedBillingFrequency}` : ''}</p>
            </div>
          )}
          {(selectedContract as any).invoicingFrequency && (
            <div>
              <p className="text-xs text-muted-foreground">Invoicing Frequency</p>
              <p className="font-medium capitalize">{(selectedContract as any).invoicingFrequency}</p>
            </div>
          )}
          {(selectedContract as any).paymentTerms && (
            <div>
              <p className="text-xs text-muted-foreground">Payment Terms</p>
              <p className="font-medium">Net {(selectedContract as any).paymentTerms}</p>
            </div>
          )}
          {(selectedContract as any).customerCurrency && (
            <div>
              <p className="text-xs text-muted-foreground">Customer Currency</p>
              <p className="font-medium">{(selectedContract as any).customerCurrency}</p>
            </div>
          )}
        </div>
      </div>
        );
      })()}

      {/* Timesheet Periods & Pay Dates — derived from the contract's frequency + payment schedule */}
      {selectedContract.requiresTimesheet && selectedContract.timesheetFrequency && selectedContract.startDate && (() => {
        let schedule: PeriodScheduleEntry[] = [];
        try {
          schedule = generatePeriodSchedule(
            {
              startDate: (selectedContract as any).firstTimesheetStartDate || selectedContract.startDate,
              endDate: selectedContract.endDate || null,
              timesheetFrequency: selectedContract.timesheetFrequency,
              timesheetCalculationMethod: (selectedContract as any).timesheetCalculationMethod,
              paymentScheduleType: (selectedContract as any).paymentScheduleType,
              paymentDay: (selectedContract as any).paymentDay,
              paymentDaysAfterPeriod: (selectedContract as any).paymentDaysAfterPeriod,
              payFrequency: selectedContract.payFrequency,
            },
            6,
          );
        } catch {
          schedule = [];
        }
        if (schedule.length === 0) return null;
        return (
          <div className="border rounded-lg overflow-hidden">
            <div className="px-4 py-2 bg-secondary-50 border-b flex items-center justify-between">
              <p className="text-xs font-semibold uppercase tracking-wide text-secondary-700">Timesheet Periods &amp; Pay Dates</p>
              <Badge variant="secondary" className="text-[10px]">Next {schedule.length}</Badge>
            </div>
            <PeriodScheduleTable schedule={schedule} size="compact" />
          </div>
        );
      })()}

      {/* Project rate lines — only when contract uses multiple rates */}
      {selectedContract.rateStructure === 'multiple' && (
        <div className="border rounded-lg overflow-hidden">
          <div className="px-4 py-2 bg-secondary-50 border-b flex items-center justify-between">
            <p className="text-xs font-semibold uppercase tracking-wide text-secondary-700">Project Rate Lines</p>
            <Badge variant="secondary" className="text-[10px]">Multi-rate</Badge>
          </div>
          <ContractRateLinesPanel
            contractId={selectedContract.id}
            currency={selectedContract.currency}
            rateType={selectedContract.rateType}
            billedRateLabel={getBilledRateLabel(selectedContract, (user as any)?.userType)}
          />
        </div>
      )}

      {/* Tier discounts — client-work contracts only, not visible to workers or host clients */}
      {selectedContract.isForClient && (user as any)?.userType !== 'worker' &&
       (selectedContract as any)?.viewerRole !== 'host_client' && (
        <div className="border rounded-lg overflow-hidden">
          <div className="px-4 py-2 bg-secondary-50 border-b flex items-center justify-between">
            <p className="text-xs font-semibold uppercase tracking-wide text-secondary-700">Tier Discounts</p>
            <Badge variant="secondary" className="text-[10px]">Client billing</Badge>
          </div>
          <ContractTierDiscountsPanel
            contractId={selectedContract.id}
            startDate={selectedContract.startDate}
          />
        </div>
      )}

      {/* Client / Project info — only when isForClient. Prefer the linked host-client
          business record's fields (customerBusiness.*); fall back to legacy contract fields. */}
      {selectedContract.isForClient && (
        (selectedContract as any).clientName ||
        (selectedContract as any).clientAddress ||
        (selectedContract as any).customerBusinessName ||
        (selectedContract as any).customerBusiness?.name ||
        (selectedContract as any).customerBusiness?.address
      ) && (
        <div className="border rounded-lg overflow-hidden">
          <div className="px-4 py-2 bg-secondary-50 border-b">
            <p className="text-xs font-semibold uppercase tracking-wide text-secondary-700">Client / Project</p>
          </div>
          <div className="grid grid-cols-2 gap-4 p-4 text-sm">
            {((selectedContract as any).customerBusiness?.name || (selectedContract as any).customerBusinessName) && (
              <div><span className="text-xs text-muted-foreground">Host Client: </span><span className="font-medium">{(selectedContract as any).customerBusiness?.name || (selectedContract as any).customerBusinessName}</span></div>
            )}
            {(selectedContract as any).clientName && (
              <div><span className="text-xs text-muted-foreground">Client Name: </span><span className="font-medium">{(selectedContract as any).clientName}</span></div>
            )}
            {(selectedContract as any).clientCountry && (
              <div><span className="text-xs text-muted-foreground">Country: </span><span className="font-medium">{(selectedContract as any).clientCountry}</span></div>
            )}
            {(selectedContract as any).clientCity && (
              <div><span className="text-xs text-muted-foreground">City: </span><span className="font-medium">{(selectedContract as any).clientCity}</span></div>
            )}
            {((selectedContract as any).customerBusiness?.contactEmail || (selectedContract as any).clientContactEmail) && (
              <div><span className="text-xs text-muted-foreground">Contact Email: </span><span className="font-medium">{(selectedContract as any).customerBusiness?.contactEmail || (selectedContract as any).clientContactEmail}</span></div>
            )}
            {(selectedContract as any).clientContactPhone && (
              <div><span className="text-xs text-muted-foreground">Contact Phone: </span><span className="font-medium">{(selectedContract as any).clientContactPhone}</span></div>
            )}
            {((selectedContract as any).customerBusiness?.address || (selectedContract as any).clientAddress) && (
              <div className="col-span-2"><span className="text-xs text-muted-foreground">Address: </span><span className="font-medium whitespace-pre-wrap">{(selectedContract as any).customerBusiness?.address || (selectedContract as any).clientAddress}</span></div>
            )}
          </div>
        </div>
      )}

      {/* Host client confirmation — Customer Work only; SDP and the employing business update it */}
      {selectedContract.isForClient && (user as any)?.userType !== 'worker' && (
        <HostClientConfirmationPanel
          contract={selectedContract}
          canUpdate={canUseContractActions(user as any, selectedContract)}
          showNote={(selectedContract as any)?.viewerRole !== 'host_client'}
          onUpdate={() => openQuickAction(selectedContract, 'confirm')}
        />
      )}

      {/* SDP / Third-party entity references */}
      {((selectedContract as any).sdpEntityId || (selectedContract as any).thirdPartyBusinessId || (selectedContract as any).thirdPartyBusinessName) && (
        <div className="border rounded-lg overflow-hidden">
          <div className="px-4 py-2 bg-secondary-50 border-b">
            <p className="text-xs font-semibold uppercase tracking-wide text-secondary-700">Entity References</p>
          </div>
          <div className="grid grid-cols-2 gap-4 p-4 text-sm">
            {(selectedContract as any).sdpEntityId && (
              <div><span className="text-xs text-muted-foreground">SDP Entity: </span><span className="font-medium">{(selectedContract as any).sdpEntityId}</span></div>
            )}
            {(selectedContract as any).thirdPartyBusinessName && (
              <div><span className="text-xs text-muted-foreground">Third Party Vendor: </span><span className="font-medium">{(selectedContract as any).thirdPartyBusinessName}</span></div>
            )}
          </div>
        </div>
      )}

      {/* Job Description */}
      {(selectedContract as any).jobDescription && (
        <div className="border rounded-lg overflow-hidden">
          <div className="px-4 py-2 bg-secondary-50 border-b">
            <p className="text-xs font-semibold uppercase tracking-wide text-secondary-700">Job Description</p>
          </div>
          <div className="p-4">
            <p className="text-sm whitespace-pre-wrap text-secondary-800">{(selectedContract as any).jobDescription}</p>
          </div>
        </div>
      )}

      {/* Signature Activity */}
      {(selectedContract.signedAt || (selectedContract as any).emailSentAt || (selectedContract as any).emailViewedAt || (selectedContract as any).signatureText) && (
        <div className="border rounded-lg overflow-hidden">
          <div className="px-4 py-2 bg-secondary-50 border-b">
            <p className="text-xs font-semibold uppercase tracking-wide text-secondary-700">{getSigningVocabulary((selectedContract as any).signingMode).activityTitle}</p>
          </div>
          <div className="grid grid-cols-2 gap-4 p-4 text-sm">
            {(selectedContract as any).emailSentAt && (
              <div><span className="text-xs text-muted-foreground">Email Sent: </span><span className="font-medium">{new Date((selectedContract as any).emailSentAt).toLocaleString()}</span></div>
            )}
            {(selectedContract as any).emailViewedAt && (
              <div><span className="text-xs text-muted-foreground">Email Viewed: </span><span className="font-medium">{new Date((selectedContract as any).emailViewedAt).toLocaleString()}</span></div>
            )}
            {selectedContract.signedAt && (
              <div><span className="text-xs text-muted-foreground">{getSigningVocabulary((selectedContract as any).signingMode).doneLabel}: </span><span className="font-medium">{new Date(selectedContract.signedAt).toLocaleString()}</span></div>
            )}
            {(selectedContract as any).signatureText && (
              <div><span className="text-xs text-muted-foreground">{(selectedContract as any).signedVia === SIGNED_ON_BEHALF ? "Acknowledged By" : getSigningVocabulary((selectedContract as any).signingMode).doneByLabel}: </span><span className="font-medium">{(selectedContract as any).signatureText}</span></div>
            )}
            {(selectedContract as any).signedVia === SIGNED_ON_BEHALF && (
              <>
                <div data-testid="text-acknowledgment-recorded-by"><span className="text-xs text-muted-foreground">Recorded on behalf by: </span><span className="font-medium">{(selectedContract as any).signedOnBehalfByName || "SDP Global Pay"}</span></div>
                {(selectedContract as any).signedOnBehalfDate && (
                  <div><span className="text-xs text-muted-foreground">Acknowledged outside the platform on: </span><span className="font-medium">{formatSummaryDate((selectedContract as any).signedOnBehalfDate)}</span></div>
                )}
                {/* The server leaves the note out for workers and host clients. */}
                {(selectedContract as any).signedOnBehalfNote && (
                  <div className="col-span-2" data-testid="text-acknowledgment-note"><span className="text-xs text-muted-foreground">How it was confirmed: </span><span className="font-medium whitespace-pre-wrap">{(selectedContract as any).signedOnBehalfNote}</span></div>
                )}
              </>
            )}
          </div>
        </div>
      )}

    </div>
  );
}
