import { InfoIcon, CheckCircle, Clock, FileText } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { BillingTermsCard } from "@/features/contracts/components/contract-wizard/BillingTermsCard";
import {
  CustomerInvoicingCard,
} from "@/features/contracts/components/contract-wizard/CustomerInvoicingCard";
import { QUOTE_WORKER_ID } from "@/features/contracts/lib/contractWizard";
import { getSigningVocabulary } from "@shared/contractHelpers";
import { escapeHtml } from "@shared/escapeHtml";
import type { ContractWizardState } from "@/features/contracts/hooks/useContractWizard";

/** Step 5: preview and create. */
export function ContractGenerationStep({ wizard }: { wizard: ContractWizardState }) {
  const {
    formData, user, workers, roleTitles, countries, previewContractMutation, toast,
    isSDPInternal, termsBusinessId, createContractMutation, invoicingChoiceComplete,
    termsSatisfied, finalStepBlockedReason, setStep, onOpenChange,
  } = wizard;

  return (
    <>
      {/* Contract Generation and E-Signature */}
      <div className="space-y-6">
        {formData.rateType === 'annual' ? (
          <Card className="bg-amber-50 border border-amber-300">
            <CardContent className="p-4">
              <h4 className="font-medium text-amber-900 mb-2 flex items-center gap-2">
                <InfoIcon className="h-5 w-5 text-amber-700" />
                Salary Contract: Pay Breakdown
              </h4>
              <p className="text-sm text-amber-800">
                SDP Global Pay adds the pay breakdown across base salary, allowances, and superannuation/pension after the contract is saved. The contract can be sent to the worker at any time; if the worker should see the breakdown, wait until it has been added.
              </p>
            </CardContent>
          </Card>
        ) : (
          <Card className="bg-green-50 border border-green-200">
            <CardContent className="p-4">
              <h4 className="font-medium text-green-800 mb-2 flex items-center gap-2">
                <CheckCircle className="h-5 w-5 text-green-600" />
                Ready to Issue Contract
              </h4>
              <p className="text-sm text-green-700">
                {formData.signingMode === 'acknowledgment'
                  ? 'This contract was signed outside the platform. Review the summary below and send it to the worker for acknowledgment.'
                  : <>
                      {(user as any)?.userType === 'sdp_internal'
                        ? `This ${formData.employmentType.replace(/_/g, ' ')} contract is ready for generation and can be issued directly.`
                        : `Your ${formData.employmentType === 'contractor' ? 'independent contractor' : 'third party company'} engagement can be issued directly.`}
                      {' '}Review the contract details below and send for e-signature.
                    </>}
              </p>
            </CardContent>
          </Card>
        )}

        {/* Contract Summary */}
        <Card>
          <CardContent className="p-4">
            <h4 className="font-medium text-secondary-900 mb-4">Contract Summary</h4>
            <div className="grid grid-cols-2 gap-4 text-sm">
              <div>
                <span className="font-medium">Worker:</span> {workers.find((w: any) => w.id === formData.workerId)?.firstName} {workers.find((w: any) => w.id === formData.workerId)?.lastName}
              </div>
              <div>
                <span className="font-medium">Role:</span> {formData.customRoleTitle || roleTitles.find((r: any) => r.id === formData.roleTitleId)?.title}
              </div>
              <div>
                <span className="font-medium">Type:</span> {formData.employmentType.replace(/_/g, ' ').replace(/\b\w/g, (l: string) => l.toUpperCase())}
              </div>
              <div>
                <span className="font-medium">Country:</span> {countries.find((c: any) => c.id === formData.countryId)?.name}
              </div>
              <div>
                {formData.rateType === 'annual'
                  ? <><span className="font-medium">Total Package (CTC):</span> {formData.currency} {formData.totalPackageValue} per year</>
                  : <><span className="font-medium">Rate:</span> {formData.currency} {formData.rate} / {formData.rateType}{formData.rateStructure === 'multiple' ? ' (multiple rates)' : ''}</>
                }
              </div>
              <div>
                <span className="font-medium">Period:</span> {formData.startDate} to {formData.endDate || 'Ongoing'}
              </div>
              <div className="col-span-2" data-testid="text-summary-signing-mode">
                <span className="font-medium">Signing:</span> {getSigningVocabulary(formData.signingMode).modeLabel}
              </div>
            </div>
            {formData.signingMode === 'acknowledgment' && (
              <p className="mt-3 text-xs text-secondary-600">
                This summary, with the timesheet, payment and workplace terms, is what the worker will be asked to acknowledge.
              </p>
            )}
          </CardContent>
        </Card>

        <CustomerInvoicingCard wizard={wizard} />

        <BillingTermsCard wizard={wizard} />

        {/* Preview and Action Buttons */}
        <div className="flex flex-col sm:flex-row gap-3">
          {formData.signingMode !== 'acknowledgment' && (
          <Button
            data-testid="button-preview-contract"
            type="button"
            variant="outline"
            className="flex-1"
            disabled={previewContractMutation.isPending}
            onClick={async () => {
              if (!formData.templateId || !formData.workerId) {
                toast({
                  title: "Missing Information",
                  description: "Please select a template and worker before previewing.",
                  variant: "destructive",
                });
                return;
              }
              if (formData.workerId === QUOTE_WORKER_ID) {
                toast({
                  title: "Preview after creating",
                  description: "The quote's employee becomes a worker when the contract is saved, so the document can be previewed from the contract afterwards.",
                });
                return;
              }

              // Prepare contract data for preview
              const contractData = {
                agreementDate: new Date().toLocaleDateString(),
                serviceDescription: formData.roleDescription,
                startDate: formData.startDate,
                endDate: formData.endDate,
                rateAmount: formData.rate,
                rateCurrency: formData.currency,
                rateType: formData.rateType,
                // Employer for the {{sdpEntity*}} variables (SDP or the business's own entity)
                countryId: formData.countryId,
                employerType: formData.employerType,
                businessEntityId: formData.businessEntityId,
              };

              try {
                // The contract's business (SDP: the one it is for; business user: their own),
                // else the selected worker's business.
                const selectedWorker = workers.find((w: any) => w.id === formData.workerId);
                const businessId = (isSDPInternal ? termsBusinessId : (user as any)?.business?.id) || selectedWorker?.businessId;
            
                if (!businessId) {
                  toast({
                    title: "Business Not Found",
                    description: "Unable to determine business for contract preview. Please ensure the worker is associated with a business.",
                    variant: "destructive",
                  });
                  return;
                }

                const result = await previewContractMutation.mutateAsync({
                  templateId: formData.templateId,
                  businessId: businessId,
                  workerId: formData.workerId,
                  contractData
                });

                // Try to open contract in new window, with fallback for popup blockers
                console.log('Opening contract preview with content length:', result.content?.length);
            
                const newWindow = window.open('', '_blank', 'width=900,height=700,scrollbars=yes,resizable=yes');
            
                if (newWindow) {
                  console.log('New window opened successfully');
                  newWindow.document.write(`
                            <html>
                              <head>
                                <title>Contract Preview - ${escapeHtml(result.templateName || 'Contract')}</title>
                                <style>
                                  body {
                                    font-family: 'Times New Roman', Times, serif;
                                    line-height: 1.6;
                                    max-width: 800px;
                                    margin: 0 auto;
                                    padding: 40px 20px;
                                    background: #fff;
                                    color: #333;
                                  }
                                  h1, h2, h3 { color: #2c3e50; }
                                  .header { text-align: center; margin-bottom: 30px; }
                                  .contract-body { 
                                    white-space: pre-line;
                                    word-wrap: break-word;
                                  }
                                  @media print {
                                    body { padding: 20px; }
                                  }
                                </style>
                              </head>
                              <body>
                                <div class="header">
                                  <h1>CONTRACT PREVIEW</h1>
                                  <p><em>This is a preview of the fully merged contract template</em></p>
                                </div>
                                <div class="contract-body">${escapeHtml(result.content || 'No content available')}</div>
                              </body>
                            </html>
                          `);
                  newWindow.document.close();
                  newWindow.focus();
                } else {
                  console.warn('Popup blocked - showing fallback toast');
                  toast({
                    title: "Popup Blocked",
                    description: "Your browser blocked the popup window. Please disable popup blocker for this site or try again.",
                    variant: "destructive",
                  });
              
                  // Fallback: Show content in current tab
                  const blob = new Blob([`
                            <html>
                              <head><title>Contract Preview</title></head>
                              <body style="font-family: Arial; max-width: 800px; margin: 20px auto; padding: 20px;">
                                <h1>Contract Preview</h1>
                                <pre style="white-space: pre-wrap; word-wrap: break-word;">${escapeHtml(result.content || 'No content available')}</pre>
                              </body>
                            </html>
                          `], { type: 'text/html' });
                  const url = URL.createObjectURL(blob);
                  window.open(url, '_blank');
                }
              } catch (error) {
                console.error('Contract preview error:', error);
              }
            }}
          >
            {previewContractMutation.isPending ? (
              <Clock className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <FileText className="mr-2 h-4 w-4" />
            )}
            {previewContractMutation.isPending ? 'Generating Preview...' : 'Preview Contract'}
          </Button>
          )}
      
          <Button
            type="submit"
            className={`flex-1 ${formData.rateType === 'annual' ? 'bg-amber-600 hover:bg-amber-700' : ''}`}
            disabled={createContractMutation.isPending || !invoicingChoiceComplete || !termsSatisfied}
            title={finalStepBlockedReason}
          >
            {createContractMutation.isPending ? (
              <>
                <Clock className="mr-2 h-4 w-4 animate-spin" />
                {formData.rateType === 'annual' ? 'Submitting to SDP...' : 'Generating Contract...'}
              </>
            ) : (
              <>
                <CheckCircle className="mr-2 h-4 w-4" />
                {formData.rateType === 'annual' ? 'Submit to SDP' : 'Generate Contract'}
              </>
            )}
          </Button>
        </div>
      </div>

      {/* Actions */}
      <div className="flex justify-between">
        <Button
          type="button"
          variant="outline"
          onClick={() => setStep(4)}
        >
          Back to Contract Details
        </Button>
        <Button
          type="button"
          variant="outline"
          onClick={() => onOpenChange(false)}
        >
          Cancel
        </Button>
      </div>
    </>
  );
}
