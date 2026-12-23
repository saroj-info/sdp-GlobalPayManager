import { InfoIcon, DollarSign } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "@/components/ui/select";
import type { ContractWizardState } from "@/features/contracts/hooks/useContractWizard";

/** Step 3: how the host client is billed. */
export function BillingSetupStep({ wizard }: { wizard: ContractWizardState }) {
  const { formData, setFormData, isInternalOnBehalf, setStep } = wizard;

  return (
    <>
      {/* Customer Invoicing Question - only show if customer work is selected */}
      {formData.isForClient ? (
        <>
          {/* Customer invoicing: Invoice Separately applies by default. The
              Billing Agent / Auto Invoice choice is asked on the final step
              (CustomerInvoicingCard), above the SDP billing terms card. */}
          <div
            className="flex items-start gap-2 rounded-lg border border-secondary-200 bg-secondary-50 p-4 text-sm text-secondary-700"
            data-testid="text-customer-invoicing-default"
          >
            <InfoIcon className="h-4 w-4 mt-0.5 shrink-0 text-secondary-500" />
            <span>
              <span className="font-medium text-secondary-900">Customer invoicing:</span>{' '}
              Invoice Separately applies by default: your business invoices the host client.
              On the last step you can ask SDP Global Pay to invoice the host client for you instead.
            </span>
          </div>

          {/* Customer Billing Details - show for all billing modes when isForClient */}
          {formData.billingMode !== 'direct' && (
            <Card className="border-accent-200 bg-accent-50">
              <CardContent className="p-6 space-y-4">
                <h3 className="text-lg font-semibold text-secondary-900 flex items-center gap-2">
                  <DollarSign className="h-5 w-5 text-accent-600" />
                  Client Billing Setup
                </h3>

                {/* Client Billing Type toggle */}
                <div>
                  <Label className="text-sm font-medium text-secondary-700 mb-2 block">Billing Type</Label>
                  <RadioGroup
                    value={formData.clientBillingType || 'rate_based'}
                    onValueChange={(value) => {
                      const updates: any = { clientBillingType: value };
                      if (value === 'fixed_price') {
                        updates.customerBillingRate = '';
                      } else {
                        updates.fixedBillingAmount = '';
                      }
                      setFormData({ ...formData, ...updates });
                    }}
                    className="grid grid-cols-2 gap-3"
                  >
                    <div className={`flex items-start space-x-3 p-3 border rounded-lg cursor-pointer ${(formData.clientBillingType || 'rate_based') === 'rate_based' ? 'border-accent-500 bg-white' : 'border-secondary-300 bg-white'}`}>
                      <RadioGroupItem value="rate_based" id="billing-rate-based" className="mt-0.5" />
                      <Label htmlFor="billing-rate-based" className="cursor-pointer">
                        <div className="font-medium text-secondary-900">Rate-Based</div>
                        <div className="text-xs text-secondary-500">Client billed per hour or day × rate</div>
                      </Label>
                    </div>
                    <div className={`flex items-start space-x-3 p-3 border rounded-lg cursor-pointer ${formData.clientBillingType === 'fixed_price' ? 'border-accent-500 bg-white' : 'border-secondary-300 bg-white'}`}>
                      <RadioGroupItem value="fixed_price" id="billing-fixed-price" className="mt-0.5" />
                      <Label htmlFor="billing-fixed-price" className="cursor-pointer">
                        <div className="font-medium text-secondary-900">Fixed Price</div>
                        <div className="text-xs text-secondary-500">Client billed a set amount per period</div>
                      </Label>
                    </div>
                  </RadioGroup>
                </div>

                {/* Rate-Based: info note — rates set in Step 4 */}
                {(formData.clientBillingType || 'rate_based') === 'rate_based' && (
                  <div className="p-3 bg-blue-50 border border-blue-200 rounded-lg text-sm text-blue-800 flex items-start gap-2">
                    <InfoIcon className="h-4 w-4 mt-0.5 shrink-0" />
                    <span>Client billing rates will be configured alongside worker rates in the next step, ensuring you can set the correct margin per rate line.</span>
                  </div>
                )}

                {/* Fixed Price fields */}
                {formData.clientBillingType === 'fixed_price' && (
                  <div className="space-y-4">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div>
                        <Label htmlFor="fixedBillingAmount">Fixed Billing Amount *</Label>
                        <Input
                          id="fixedBillingAmount"
                          type="number"
                          step="0.01"
                          value={formData.fixedBillingAmount}
                          onChange={(e) => setFormData({ ...formData, fixedBillingAmount: e.target.value })}
                          placeholder="5000.00"
                          className="bg-white"
                        />
                      </div>
                      <div>
                        <Label htmlFor="customerCurrency">Client Currency</Label>
                        <Select
                          value={formData.customerCurrency}
                          onValueChange={(value) => setFormData({ ...formData, customerCurrency: value })}
                        >
                          <SelectTrigger className="bg-white">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="USD">USD - US Dollar</SelectItem>
                            <SelectItem value="AUD">AUD - Australian Dollar</SelectItem>
                            <SelectItem value="GBP">GBP - British Pound</SelectItem>
                            <SelectItem value="EUR">EUR - Euro</SelectItem>
                            <SelectItem value="CAD">CAD - Canadian Dollar</SelectItem>
                            <SelectItem value="NZD">NZD - New Zealand Dollar</SelectItem>
                            <SelectItem value="SGD">SGD - Singapore Dollar</SelectItem>
                            <SelectItem value="JPY">JPY - Japanese Yen</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                      <div>
                        <Label htmlFor="fixedBillingFrequency">Billing Frequency</Label>
                        <Select
                          value={formData.fixedBillingFrequency || 'monthly'}
                          onValueChange={(value) => setFormData({ ...formData, fixedBillingFrequency: value })}
                        >
                          <SelectTrigger className="bg-white">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="weekly">Weekly</SelectItem>
                            <SelectItem value="fortnightly">Fortnightly</SelectItem>
                            <SelectItem value="monthly">Monthly</SelectItem>
                            <SelectItem value="per_project">Per Project</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                      <div>
                        <Label htmlFor="paymentTerms">Payment Terms (Days)</Label>
                        <Select
                          value={formData.paymentTerms}
                          onValueChange={(value) => setFormData({ ...formData, paymentTerms: value })}
                        >
                          <SelectTrigger className="bg-white">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="0">Payment on Receipt</SelectItem>
                            <SelectItem value="7">7 Days</SelectItem>
                            <SelectItem value="14">14 Days</SelectItem>
                            <SelectItem value="30">30 Days</SelectItem>
                            <SelectItem value="45">45 Days</SelectItem>
                            <SelectItem value="60">60 Days</SelectItem>
                            <SelectItem value="90">90 Days</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                    </div>
                    <div className="text-xs text-secondary-600 bg-white p-2 rounded border border-secondary-200">
                      The client will be invoiced this fixed amount per period regardless of hours worked.
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          )}
        </>
      ) : (
        <Card className="border-secondary-200 bg-secondary-50">
          <CardContent className="p-6 text-center">
            <div className="text-secondary-600">
              <p className="text-lg font-medium mb-2">Internal Work Selected</p>
              <p>No customer billing setup required for internal work arrangements.</p>
              {isInternalOnBehalf && (
                <p className="mt-2 text-sm text-secondary-500">You can enter the rate SDP charges the business in the next step, under Pay Structure.</p>
              )}
            </div>
          </CardContent>
        </Card>
      )}

      <div className="flex justify-between mt-6">
        <Button
          type="button"
          variant="outline"
          onClick={() => setStep(2)}
        >
          Back to Customer Details
        </Button>
        <Button
          type="button"
          data-testid="button-continue-step3"
          onClick={() => setStep(4)}
          disabled={!!(formData.isForClient && formData.billingMode !== 'direct' && formData.clientBillingType === 'fixed_price' && !formData.fixedBillingAmount)}
        >
          Continue to Contract Details
        </Button>
      </div>
    </>
  );
}
