import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { BillingTermsDialog } from "@/features/contracts/components/billing-terms-dialog";
import { type ContractWizardModalProps } from "@/features/contracts/lib/contractWizard";
import { useContractWizard } from "@/features/contracts/hooks/useContractWizard";
import { WizardProgress } from "@/features/contracts/components/contract-wizard/WizardProgress";
import { WorkerLocationStep } from "@/features/contracts/components/contract-wizard/WorkerLocationStep";
import { CustomerDetailsStep } from "@/features/contracts/components/contract-wizard/CustomerDetailsStep";
import { BillingSetupStep } from "@/features/contracts/components/contract-wizard/BillingSetupStep";
import { ContractDetailsStep } from "@/features/contracts/components/contract-wizard/ContractDetailsStep";
import { ContractGenerationStep } from "@/features/contracts/components/contract-wizard/ContractGenerationStep";
import { PeriodPreviewDialog } from "@/features/contracts/components/contract-wizard/PeriodPreviewDialog";

export function ContractWizardModal(props: ContractWizardModalProps) {
  const wizard = useContractWizard(props);
  const {
    step, user, formData, setBillingTermsAcceptance, setBillingTermsVersion,
    billingTermsDialogOpen, setBillingTermsDialogOpen, billingTermsViewOpen,
    setBillingTermsViewOpen, setBillingTermsSkipped, termsMode, termsBusinessId,
    termsBusinessName, existingTermsAcceptance, handleSubmit, open, onOpenChange, editMode,
    existingContract,
  } = wizard;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{editMode ? 'Edit Contract' : 'Create New Contract'}</DialogTitle>
        </DialogHeader>

        {/* Progress Steps */}
        <WizardProgress wizard={wizard} />

        <form onSubmit={handleSubmit} className="space-y-6">
          {step === 1 && (
            <WorkerLocationStep wizard={wizard} />
          )}

          {step === 2 && (
            <CustomerDetailsStep wizard={wizard} />
          )}

          {step === 3 && (
            <BillingSetupStep wizard={wizard} />
          )}

          {step === 4 && (
            <ContractDetailsStep wizard={wizard} />
          )}

          {step === 5 && (
            <ContractGenerationStep wizard={wizard} />
          )}
        </form>
      </DialogContent>

      {/* Period Preview Dialog */}
      <PeriodPreviewDialog wizard={wizard} />

      {/* SDP billing terms: accept (business user) / record offline (SDP) / view stored */}
      <BillingTermsDialog
        open={billingTermsDialogOpen}
        onOpenChange={setBillingTermsDialogOpen}
        mode={termsMode}
        businessId={termsBusinessId}
        countryId={formData.countryId || undefined}
        businessName={termsBusinessName}
        onAccepted={(payload, terms) => {
          setBillingTermsAcceptance(payload);
          setBillingTermsVersion(terms);
          setBillingTermsSkipped(false);
        }}
        allowSkip
        onSkip={() => setBillingTermsSkipped(true)}
      />
      <BillingTermsDialog
        open={billingTermsViewOpen}
        onOpenChange={setBillingTermsViewOpen}
        mode="read_only"
        existingAcceptance={existingTermsAcceptance}
        contractId={existingContract?.id}
      />
    </Dialog>
  );
}
