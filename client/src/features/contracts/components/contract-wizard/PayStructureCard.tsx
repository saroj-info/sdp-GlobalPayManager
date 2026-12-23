import { InfoIcon } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "@/components/ui/select";
import type { ContractWizardState } from "@/features/contracts/hooks/useContractWizard";
import { HourlyDailyRateFields } from "./HourlyDailyRateFields";

/** Pay mode and rates. */
export function PayStructureCard({ wizard }: { wizard: ContractWizardState }) {
  const {
    formData, setFormData, isAuEmployee, projectRateLines, setProjectRateLines, auMultiBaseInput,
    showBillingRate, billedParty, isInternalOnBehalf,
  } = wizard;

  return (
    <Card className="bg-secondary-50 border border-secondary-200">
      <CardContent className="p-4 space-y-5">
        <h4 className="font-semibold text-secondary-900">Pay Structure</h4>

        {/* Pay Mode: Hourly / Daily / Fixed Salary */}
        <div>
          <Label className="text-sm font-medium text-secondary-700 mb-2 block">Pay Mode</Label>
          <RadioGroup
            value={formData.rateType}
            onValueChange={(value) => {
              const updates: any = { rateType: value };
              if (value === 'annual') {
                updates.rateStructure = 'single';
              }
              setFormData({ ...formData, ...updates });
            }}
            className="grid grid-cols-3 gap-3"
          >
            <div className={`flex items-start space-x-3 p-3 border rounded-lg cursor-pointer ${formData.rateType === 'hourly' ? 'border-primary-500 bg-primary-50' : 'border-secondary-300 bg-white'}`}>
              <RadioGroupItem value="hourly" id="pay-hourly" className="mt-0.5" />
              <Label htmlFor="pay-hourly" className="cursor-pointer">
                <div className="font-medium text-secondary-900">Hourly</div>
                <div className="text-xs text-secondary-500">Paid per hour worked</div>
              </Label>
            </div>
            <div className={`flex items-start space-x-3 p-3 border rounded-lg cursor-pointer ${formData.rateType === 'daily' ? 'border-primary-500 bg-primary-50' : 'border-secondary-300 bg-white'}`}>
              <RadioGroupItem value="daily" id="pay-daily" className="mt-0.5" />
              <Label htmlFor="pay-daily" className="cursor-pointer">
                <div className="font-medium text-secondary-900">Daily</div>
                <div className="text-xs text-secondary-500">Paid per day worked</div>
              </Label>
            </div>
            <div className={`flex items-start space-x-3 p-3 border rounded-lg cursor-pointer ${formData.rateType === 'annual' ? 'border-primary-500 bg-primary-50' : 'border-secondary-300 bg-white'}`}>
              <RadioGroupItem value="annual" id="pay-salary" className="mt-0.5" />
              <Label htmlFor="pay-salary" className="cursor-pointer">
                <div className="font-medium text-secondary-900">Fixed Salary</div>
                <div className="text-xs text-secondary-500">Fixed amount per period</div>
              </Label>
            </div>
          </RadioGroup>
        </div>

        {/* Rate Structure (Hourly/Daily only) — shown ABOVE rates */}
        {(formData.rateType === 'hourly' || formData.rateType === 'daily') && (() => {
          const auLocksToMultiple =
            isAuEmployee && Boolean(formData.auAwardCode) && formData.auRateMode !== 'negotiated_flat_rate';
          const auLocksToSingle =
            isAuEmployee && Boolean(formData.auAwardCode) && formData.auRateMode === 'negotiated_flat_rate';
          return (
          <div>
            <Label className="text-sm font-medium text-secondary-700 mb-2 block">Rate Structure</Label>
            <RadioGroup
              value={formData.rateStructure}
              onValueChange={(value) => {
                if (value === 'single' && auLocksToMultiple) return;
                if (value === 'multiple' && auLocksToSingle) return;
                const updates: any = { rateStructure: value };
                if (value === 'multiple' && projectRateLines.length === 0) {
                  setProjectRateLines([{ projectName: 'Standard Rate', projectCode: '', rateType: formData.rateType, rate: auMultiBaseInput || formData.rate || '', clientRate: '', currency: formData.currency || 'AUD', isDefault: true }]);
                }
                if (value === 'single') {
                  setProjectRateLines([]);
                }
                setFormData({ ...formData, ...updates });
              }}
              className="grid grid-cols-2 gap-3"
            >
              <div className={`flex items-start space-x-3 p-3 border rounded-lg ${auLocksToMultiple ? 'opacity-45 cursor-not-allowed bg-gray-100 border-gray-200' : formData.rateStructure !== 'multiple' ? 'cursor-pointer border-primary-500 bg-primary-50' : 'cursor-pointer border-secondary-300 bg-white'}`}>
                <RadioGroupItem value="single" id="rate-single" disabled={auLocksToMultiple} className="mt-0.5" />
                <Label htmlFor="rate-single" className={auLocksToMultiple ? 'cursor-not-allowed' : 'cursor-pointer'}>
                  <div className="font-medium text-secondary-900">Single Rate</div>
                  <div className="text-xs text-secondary-500">
                    {auLocksToMultiple ? 'Disabled for Standard Award / EBA Rates' : 'One rate applies to all work'}
                  </div>
                </Label>
              </div>
              <div className={`flex items-start space-x-3 p-3 border rounded-lg ${auLocksToSingle ? 'opacity-45 cursor-not-allowed bg-gray-100 border-gray-200' : formData.rateStructure === 'multiple' ? 'cursor-pointer border-primary-500 bg-primary-50' : 'cursor-pointer border-secondary-300 bg-white'}`}>
                <RadioGroupItem value="multiple" id="rate-multiple" disabled={auLocksToSingle} className="mt-0.5" />
                <Label htmlFor="rate-multiple" className={auLocksToSingle ? 'cursor-not-allowed' : 'cursor-pointer'}>
                  <div className="font-medium text-secondary-900">Multiple Rates / Penalty Rates</div>
                  <div className="text-xs text-secondary-500">
                    {auLocksToSingle ? 'Disabled for Negotiated Flat Rate' : 'Different rates per project or rate type'}
                  </div>
                </Label>
              </div>
            </RadioGroup>
          </div>
          );
        })()}

        {/* Fixed Salary: CTC + currency + optional client rate */}
        {formData.rateType === 'annual' && (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label htmlFor="totalPackageValue" className="text-sm font-medium">Total Annual Package (CTC) *</Label>
                <Input
                  id="totalPackageValue"
                  type="number"
                  step="0.01"
                  value={formData.totalPackageValue}
                  onChange={(e) => setFormData({ ...formData, totalPackageValue: e.target.value, rate: e.target.value })}
                  placeholder="e.g. 85000"
                  className="mt-1 bg-white"
                />
              </div>
              <div>
                <Label htmlFor="currency" className="text-sm font-medium">Currency</Label>
                <Select value={formData.currency} onValueChange={(value) => setFormData({ ...formData, currency: value })}>
                  <SelectTrigger className="mt-1 bg-white" data-testid="select-currency"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="AUD">AUD - Australian Dollar</SelectItem>
                    <SelectItem value="NZD">NZD - New Zealand Dollar</SelectItem>
                    <SelectItem value="USD">USD - US Dollar</SelectItem>
                    <SelectItem value="GBP">GBP - British Pound</SelectItem>
                    <SelectItem value="SGD">SGD - Singapore Dollar</SelectItem>
                    <SelectItem value="CAD">CAD - Canadian Dollar</SelectItem>
                    <SelectItem value="EUR">EUR - Euro</SelectItem>
                    <SelectItem value="INR">INR - Indian Rupee</SelectItem>
                    <SelectItem value="PHP">PHP - Philippine Peso</SelectItem>
                    <SelectItem value="JPY">JPY - Japanese Yen</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-sm text-amber-800">
              SDP allocates this across base salary, allowances and statutory deductions after the contract is saved.
            </div>
            {/* Salary + Rate-Based: client billing rate (or SDP → business rate for internal on-behalf work) */}
            {showBillingRate && (
              <div className="space-y-3 p-3 bg-white rounded-lg border border-secondary-200">
                <h5 className="text-sm font-semibold text-secondary-900">{billedParty} Billing Rate</h5>
                <p className="text-xs text-secondary-600">
                  {isInternalOnBehalf
                    ? 'Optional. The rate SDP charges the business for this worker. Invoices for internal work are not generated automatically.'
                    : 'This worker is on a fixed salary, but the client will be billed based on time logged. Set the rate you charge the client per unit.'}
                </p>
                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <Label className="text-xs font-medium">Billing Basis</Label>
                    <Select value={formData.customerBillingRateType || 'daily'} onValueChange={(value) => setFormData({ ...formData, customerBillingRateType: value })}>
                      <SelectTrigger className="mt-1 bg-white h-9"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="hourly">Hourly</SelectItem>
                        <SelectItem value="daily">Daily</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <Label className="text-xs font-medium">{billedParty} Rate{isInternalOnBehalf ? '' : ' *'}</Label>
                    <Input
                      type="number"
                      step="0.01"
                      value={formData.customerBillingRate}
                      onChange={(e) => setFormData({ ...formData, customerBillingRate: e.target.value })}
                      placeholder="0.00"
                      className="mt-1 bg-white h-9"
                    />
                  </div>
                  <div>
                    <Label className="text-xs font-medium">Currency</Label>
                    <Select value={formData.customerCurrency || formData.currency} onValueChange={(value) => setFormData({ ...formData, customerCurrency: value })}>
                      <SelectTrigger className="mt-1 bg-white h-9"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="AUD">AUD</SelectItem>
                        <SelectItem value="NZD">NZD</SelectItem>
                        <SelectItem value="USD">USD</SelectItem>
                        <SelectItem value="GBP">GBP</SelectItem>
                        <SelectItem value="SGD">SGD</SelectItem>
                        <SelectItem value="CAD">CAD</SelectItem>
                        <SelectItem value="EUR">EUR</SelectItem>
                        <SelectItem value="INR">INR</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Hourly / Daily: Single Rate fields or Multiple Rate Lines table */}
        <HourlyDailyRateFields wizard={wizard} />

        {/* Salary remuneration note */}
        {formData.rateType === 'annual' && (
          <div className="p-3 bg-blue-50 border border-blue-200 rounded-lg text-sm text-blue-800 flex items-start gap-2">
            <InfoIcon className="h-4 w-4 mt-0.5 shrink-0" />
            <span>SDP will split the CTC into remuneration lines (base salary, superannuation, allowances) and confirm the breakdown before issuing the contract.</span>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
