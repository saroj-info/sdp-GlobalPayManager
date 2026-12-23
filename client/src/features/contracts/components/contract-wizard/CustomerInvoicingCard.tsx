import { DollarSign, HelpCircle, AlertCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Popover, PopoverTrigger, PopoverContent } from "@/components/ui/popover";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import type { ContractWizardState } from "@/features/contracts/hooks/useContractWizard";

// Customer Invoicing, rendered on the final step above the billing terms card
// for Customer Work. Explicit and conditional:
//   1. Gate: "Should SDP Global Pay act as billing agent?" No (default) keeps
//      Invoice Separately.
//   2. Only after Yes: the two flows (Billing Agent / Auto Invoice).
//   3. Only for the picked flow: its steps, then BillingTermsCard
//      (picking a flow makes `termsRequired` true).
// The steps describe server/modules/timesheet-approval (runAutoInvoiceForApproval).
// The flow titles are mirrored by the AI contract chat; keep them verbatim.
export function CustomerInvoicingCard({ wizard }: { wizard: ContractWizardState }) {
  const {
    formData, isFinalStep, setFormData, setBillingTermsAcceptance, setBillingTermsVersion,
    setBillingTermsSkipped, isSDPInternal, termsBusinessName, isOwnEntity, termsRequired,
    sdpBillingAgentYes, setSdpBillingAgentOptIn,
  } = wizard;

  if (!formData.isForClient || !isFinalStep) return null;
  const applyBillingMode = (mode: string) => {
    setFormData({ ...formData, billingMode: mode, invoiceCustomer: mode === 'invoice_through_platform' });
    // An acceptance (or a skip) is tied to the mode it was given for.
    setBillingTermsAcceptance(null);
    setBillingTermsVersion(null);
    setBillingTermsSkipped(false);
  };
  // An SDP user creating on behalf reads about the business by name; a business
  // user reads "your business".
  const party = isSDPInternal ? (termsBusinessName || 'the business') : 'your business';
  const partyAtStart = isSDPInternal ? (termsBusinessName || 'The business') : 'Your business';
  const partyPossessive = isSDPInternal ? `${termsBusinessName || 'the business'}'s` : 'your';
  const isSalary = formData.rateType === 'annual';
  const allBillingAgentFlows = [
    {
      value: 'invoice_through_platform',
      id: 'billing-platform',
      testId: 'option-billing-platform',
      title: 'SDP Global Pay as Billing Agent',
      description: 'SDP Global Pay is the billing entity: it invoices the host client and collects the payment.',
      steps: [
        'SDP Global Pay issues the invoice to the host client as the billing entity.',
        'The host client pays SDP Global Pay.',
        `SDP Global Pay pays the worker and transfers ${partyPossessive} margin once the host client has paid.`,
        `SDP fees, where they apply, are invoiced to ${party} separately.`,
      ],
    },
    {
      value: 'auto_invoice',
      id: 'billing-auto',
      testId: 'option-billing-auto',
      title: 'Auto Invoice upon Approval',
      description: `SDP Global Pay invoices ${party}, and ${partyPossessive} invoice to the host client is generated automatically.`,
      steps: [
        // The SDP invoice carries the worker cost only on non-salary contracts.
        isOwnEntity
          ? `SDP Global Pay invoices ${party} for SDP fees only (${partyPossessive} own entity pays the worker).`
          : isSalary
          ? `SDP Global Pay invoices ${party} for SDP fees (the salary is paid through payroll).`
          : `SDP Global Pay invoices ${party} for the worker cost plus SDP fees, to fund the worker's payment.`,
        `An invoice from ${party} to the host client is generated automatically.`,
        `${partyAtStart} collects payment from the host client directly.`,
      ],
    },
  ];
  // Own entity: SDP cannot be billing agent for another company's employee.
  const billingAgentFlows = isOwnEntity
    ? allBillingAgentFlows.filter((flow) => flow.value !== 'invoice_through_platform')
    : allBillingAgentFlows;
  const selectedFlow = termsRequired
    ? billingAgentFlows.find((flow) => flow.value === formData.billingMode)
    : undefined;
  return (
    <Card className="border-secondary-200" data-testid="card-customer-invoicing">
      <CardContent className="p-5 space-y-4">
        <div className="flex items-start gap-3">
          <DollarSign className="h-5 w-5 text-accent-600 mt-0.5" />
          <div className="flex-1 space-y-1">
            <h3 className="font-semibold text-secondary-900 flex items-center gap-2">
              Customer Invoicing
              <Popover>
                <PopoverTrigger asChild>
                  {/* type="button": a bare <button> inside the form would submit it on the final step */}
                  <Button type="button" variant="ghost" size="sm" className="p-1 h-auto" aria-label="About customer invoicing">
                    <HelpCircle className="h-4 w-4 text-secondary-500" />
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-80" align="start">
                  <div className="space-y-3">
                    <h4 className="font-semibold text-secondary-900">Customer Invoicing</h4>
                    <div className="space-y-2 text-sm">
                      <div><strong>Invoice Separately:</strong> The business invoices the host client itself and manages the customer relationship and billing directly.</div>
                      <div><strong>SDP Global Pay as Billing Agent:</strong> SDP Global Pay is the billing entity to the host client. It handles invoicing, payment collection and worker payments, and transfers the margin when the host client pays.</div>
                      <div><strong>Auto Invoice upon Approval:</strong> SDP Global Pay invoices the business from the approved timesheets, one invoice per pay period, and the business's invoice to the host client is generated automatically.</div>
                    </div>
                  </div>
                </PopoverContent>
              </Popover>
            </h3>
            <p className="text-sm text-secondary-600" data-testid="text-customer-invoicing-question">
              Should SDP Global Pay act as billing agent for this contract?
            </p>
          </div>
        </div>

        {/* 1. The gate. No is the default and means Invoice Separately. */}
        <RadioGroup
          value={sdpBillingAgentYes ? 'yes' : 'no'}
          onValueChange={(value) => {
            if (value === 'yes') {
              setSdpBillingAgentOptIn(true);
              return;
            }
            setSdpBillingAgentOptIn(false);
            // Leaving the SDP flows puts the contract back on the default.
            if (termsRequired) applyBillingMode('invoice_separately');
          }}
          className="grid grid-cols-1 gap-3 sm:grid-cols-2"
          data-testid="radio-group-sdp-billing-agent"
        >
          <div className={`flex items-start space-x-3 p-4 border rounded-lg ${!sdpBillingAgentYes ? 'border-primary-500 bg-primary-50' : 'border-secondary-300'}`}>
            <RadioGroupItem value="no" id="sdp-billing-agent-no" className="mt-0.5" data-testid="radio-sdp-billing-agent-no" />
            <Label htmlFor="sdp-billing-agent-no" className="cursor-pointer flex-1">
              <div className="font-medium text-secondary-900">No</div>
              <div className="text-sm text-secondary-600">Invoice Separately: {party} invoices the host client.</div>
            </Label>
          </div>
          <div className={`flex items-start space-x-3 p-4 border rounded-lg ${sdpBillingAgentYes ? 'border-primary-500 bg-primary-50' : 'border-secondary-300'}`}>
            <RadioGroupItem value="yes" id="sdp-billing-agent-yes" className="mt-0.5" data-testid="radio-sdp-billing-agent-yes" />
            <Label htmlFor="sdp-billing-agent-yes" className="cursor-pointer flex-1">
              <div className="font-medium text-secondary-900">Yes</div>
              <div className="text-sm text-secondary-600">SDP Global Pay handles the invoicing. Choose a flow below.</div>
            </Label>
          </div>
        </RadioGroup>

        {/* 2. The two flows, only after Yes. */}
        {sdpBillingAgentYes && (
          <div className="space-y-3" data-testid="section-billing-agent-flows">
            <p className="text-sm font-medium text-secondary-900">Choose the billing agent flow</p>
            <RadioGroup
              value={selectedFlow?.value ?? ''}
              onValueChange={(value) => applyBillingMode(value)}
              className="grid grid-cols-1 gap-3"
              data-testid="radio-group-customer-invoicing"
            >
              {billingAgentFlows.map((flow) => (
                <div
                  key={flow.value}
                  data-testid={flow.testId}
                  className={`flex items-start space-x-3 p-4 border rounded-lg ${selectedFlow?.value === flow.value ? 'border-primary-500 bg-primary-50' : 'border-secondary-300'}`}
                >
                  <RadioGroupItem value={flow.value} id={flow.id} className="mt-0.5" />
                  <Label htmlFor={flow.id} className="cursor-pointer flex-1">
                    <div className="font-medium text-secondary-900">{flow.title}</div>
                    <div className="text-sm text-secondary-600">{flow.description}</div>
                  </Label>
                </div>
              ))}
            </RadioGroup>
            {!selectedFlow && (
              <p
                className="flex items-center gap-2 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800"
                data-testid="text-customer-invoicing-pending"
              >
                <AlertCircle className="h-4 w-4 shrink-0" />
                Choose one of the two flows to continue, or select No.
              </p>
            )}
          </div>
        )}

        {/* 3. The steps of the picked flow only. */}
        {selectedFlow && (
          <div className="rounded-lg border border-accent-200 bg-accent-50/40 p-4 space-y-2" data-testid="panel-billing-flow">
            <p className="text-sm font-semibold text-secondary-900">How this flow works: {selectedFlow.title}</p>
            <p className="text-xs text-secondary-500">On each approved timesheet:</p>
            <ol className="list-decimal space-y-1 pl-5 text-sm text-secondary-600">
              {selectedFlow.steps.map((stepText) => (
                <li key={stepText}>{stepText}</li>
              ))}
            </ol>
            <p className="text-xs text-secondary-500">SDP's billing terms are requested below.</p>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
