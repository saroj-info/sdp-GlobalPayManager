import { FileText, CheckCircle, AlertCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import type { ContractWizardState } from "@/features/contracts/hooks/useContractWizard";

// SDP Billing Terms card, rendered on the final step above the submit button.
export function BillingTermsCard({ wizard }: { wizard: ContractWizardState }) {
  const {
    termsRequired, isFinalStep, termsBusinessName, isSDPInternal, termsNeededNow,
    existingTermsAcceptance, setBillingTermsViewOpen, billingTermsAcceptance,
    billingTermsVersion, setBillingTermsDialogOpen, billingTermsSkipped, setBillingTermsSkipped,
    editMode,
  } = wizard;

  if (!termsRequired || !isFinalStep) return null;
  return (
    <Card className="border-accent-200 bg-accent-50/40" data-testid="card-billing-terms">
      <CardContent className="p-5 space-y-3">
        <div className="flex items-start gap-3">
          <FileText className="h-5 w-5 text-accent-600 mt-0.5" />
          <div className="flex-1 space-y-1">
            <h3 className="font-semibold text-secondary-900">SDP Billing Terms & Conditions</h3>
            <p className="text-sm text-secondary-600">
              Because SDP Global Pay will act as the billing entity for this contract,
              {' '}{termsBusinessName ? <span className="font-medium">{termsBusinessName}</span> : 'the business'} must accept SDP's billing terms.
              {isSDPInternal && ' SDP cannot accept on the business\'s behalf; record the acceptance the business signed offline.'}
              {' '}You can download the terms as a PDF, sign on paper and upload the signed copy.
            </p>
          </div>
        </div>

        {!termsNeededNow && existingTermsAcceptance ? (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-green-200 bg-green-50 px-3 py-2 text-sm" data-testid="row-billing-terms-existing">
            <span className="flex items-center gap-2 text-green-800">
              <CheckCircle className="h-4 w-4" />
              Accepted v{existingTermsAcceptance.termsVersionNumber} by {existingTermsAcceptance.method === 'in_app' ? (existingTermsAcceptance.acceptedByName ?? 'the business') : (existingTermsAcceptance.signerName ?? 'the business')} on {new Date(existingTermsAcceptance.acceptedAt).toLocaleDateString()} ({existingTermsAcceptance.method === 'in_app' ? 'in app' : 'offline'})
            </span>
            <Button type="button" variant="outline" size="sm" onClick={() => setBillingTermsViewOpen(true)} data-testid="button-billing-terms-view-existing">View</Button>
          </div>
        ) : billingTermsAcceptance ? (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-green-200 bg-green-50 px-3 py-2 text-sm" data-testid="row-billing-terms-accepted">
            <span className="flex items-center gap-2 text-green-800">
              <CheckCircle className="h-4 w-4" />
              {billingTermsAcceptance.method === 'in_app'
                ? `Accepted v${billingTermsVersion?.versionNumber ?? ''}${billingTermsAcceptance.signedDocumentPath ? ' (signed copy attached)' : ''}`
                : `Offline acceptance recorded (v${billingTermsVersion?.versionNumber ?? ''}, signed by ${billingTermsAcceptance.signerName} on ${billingTermsAcceptance.acceptedDate})`}
            </span>
            <Button type="button" variant="outline" size="sm" onClick={() => setBillingTermsDialogOpen(true)} data-testid="button-billing-terms-change">Change</Button>
          </div>
        ) : billingTermsSkipped ? (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm" data-testid="row-billing-terms-skipped">
            <span className="flex items-center gap-2 text-amber-800">
              <AlertCircle className="h-4 w-4" />
              Skipped for now. The contract will show as "terms pending" until accepted from the contract.
            </span>
            <Button type="button" variant="outline" size="sm" onClick={() => setBillingTermsDialogOpen(true)} data-testid="button-billing-terms-open">Accept now</Button>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-3">
            <Button type="button" variant="default" onClick={() => setBillingTermsDialogOpen(true)} data-testid="button-billing-terms-open">
              {isSDPInternal ? 'Record offline acceptance' : 'Read and accept the terms'}
            </Button>
            <Button type="button" variant="ghost" onClick={() => setBillingTermsSkipped(true)} data-testid="button-billing-terms-skip-card">
              Skip for now
            </Button>
            <span className="text-xs text-secondary-500">
              {editMode ? 'This contract has no acceptance on file yet.' : 'Accept now, or skip and accept later from the contract.'}
            </span>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
