import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "@/components/ui/select";
import { NegotiatedRateWizardDialog } from "@/features/awards/components/NegotiatedRateWizardDialog";
import { AU_SET_OFF_ENTITLEMENTS } from "@shared/auRateCalculation";
import type { ContractWizardState } from "@/features/contracts/hooks/useContractWizard";

/** One rate for the whole contract. */
export function SingleRateFields({ wizard }: { wizard: ContractWizardState }) {
  const {
    formData, setFormData, isAuEmployee, wizardNrcCheck, setWizardNrcOpen, wizardNrcOpen,
    statutoryRetirementInfo, setWizardNrcCheck, showBillingRate, billedParty, isInternalOnBehalf,
  } = wizard;

  return (
    <>
      {formData.rateStructure !== 'multiple' && (
        <div className="space-y-3 p-3 bg-white rounded-lg border border-secondary-200">
          <div className="grid grid-cols-3 gap-3">
            <div className="col-span-2">
              <Label className="text-sm font-medium">{formData.rateType === 'hourly' ? 'Worker Hourly Rate' : 'Worker Daily Rate'} *</Label>
              <Input
                type="number"
                step="0.01"
                value={formData.rate}
                onChange={(e) => setFormData({ ...formData, rate: e.target.value })}
                placeholder="0.00"
                className="mt-1 bg-white"
              />
            </div>
            <div>
              <Label className="text-sm font-medium">Currency</Label>
              <Select value={formData.currency} onValueChange={(value) => setFormData({ ...formData, currency: value })}>
                <SelectTrigger className="mt-1 bg-white" data-testid="select-currency"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="AUD">AUD</SelectItem>
                  <SelectItem value="NZD">NZD</SelectItem>
                  <SelectItem value="USD">USD</SelectItem>
                  <SelectItem value="GBP">GBP</SelectItem>
                  <SelectItem value="SGD">SGD</SelectItem>
                  <SelectItem value="CAD">CAD</SelectItem>
                  <SelectItem value="EUR">EUR</SelectItem>
                  <SelectItem value="INR">INR</SelectItem>
                  <SelectItem value="PHP">PHP</SelectItem>
                  <SelectItem value="JPY">JPY</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          {/* Negotiated Flat Rate: work pattern check trigger + explicitly identified set-off entitlements */}
          {isAuEmployee && formData.auAwardCode && formData.auRateMode === 'negotiated_flat_rate' && (
            <div className="pt-2.5 border-t border-secondary-100 space-y-3">
              {/* Work Pattern Rate Check CTA + Reminder / Result Summary */}
              <div
                className={`p-3 rounded-lg border space-y-2 ${
                  wizardNrcCheck
                    ? wizardNrcCheck.calc.shortfall > 0
                      ? 'bg-red-50 border-red-200'
                      : 'bg-blue-50 border-blue-200'
                    : 'bg-amber-50/70 border-amber-200'
                }`}
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="text-xs">
                    {wizardNrcCheck ? (
                      wizardNrcCheck.calc.shortfall > 0 ? (
                        <span className="text-red-900">
                          <strong>Modelled shortfall of AUD {wizardNrcCheck.calc.shortfall.toFixed(2)}</strong>{' '}
                          ({wizardNrcCheck.payCycle}, {wizardNrcCheck.calc.totalHours.toFixed(1)} hrs vs AUD{' '}
                          {wizardNrcCheck.calc.awardTotal.toFixed(2)} award min). You can still save for review.
                        </span>
                      ) : (
                        <span className="text-blue-950">
                          <strong>Covers modelled {wizardNrcCheck.payCycle.toLowerCase()} pattern</strong>{' '}
                          ({wizardNrcCheck.calc.totalHours.toFixed(1)} hrs · headroom AUD{' '}
                          {wizardNrcCheck.calc.difference.toFixed(2)}) — subject to authorised review.
                        </span>
                      )
                    ) : (
                      <span className="text-amber-950">
                        <strong>Recommended:</strong> Test whether this negotiated hourly rate covers the worker&apos;s expected pay cycle and shift pattern.
                      </span>
                    )}
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant={wizardNrcCheck ? 'outline' : 'default'}
                    className="h-8 text-xs shrink-0"
                    disabled={!formData.rate || parseFloat(formData.rate) <= 0}
                    onClick={() => setWizardNrcOpen(true)}
                    data-testid="button-open-wizard-nrc-dialog"
                  >
                    {wizardNrcCheck ? 'Re-check Work Pattern' : 'Check Against Work Pattern'}
                  </Button>
                </div>
              </div>

              <NegotiatedRateWizardDialog
                open={wizardNrcOpen}
                onOpenChange={setWizardNrcOpen}
                awardCode={formData.auAwardCode}
                classificationName={formData.auClassificationName}
                workState={formData.auWorkState}
                employmentType={formData.employmentType}
                enteredFlatRate={parseFloat(formData.rate || '0') || 0}
                rateStatutoryBasis={formData.rateStatutoryBasis || 'exclusive'}
                statutoryRatePct={statutoryRetirementInfo.pct}
                awardBaseHourlyRate={parseFloat(formData.auAwardMinHourlyRate || '0') || 0}
                defaultPayCycle={
                  formData.timesheetFrequency === 'fortnightly' ? 'Fortnightly' : 'Weekly'
                }
                initialCheck={wizardNrcCheck}
                onConfirm={(res) => setWizardNrcCheck(res)}
              />

              <Label className="text-xs font-semibold text-secondary-800 block">
                Identified Monetary Entitlements Intended for Contractual Set-Off
              </Label>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                {AU_SET_OFF_ENTITLEMENTS.map((item) => (
                  <label key={item} className="flex items-center gap-1.5 text-xs cursor-pointer">
                    <Checkbox
                      checked={(formData.auCoveredEntitlements || []).includes(item)}
                      onCheckedChange={(checked) => {
                        const cur = formData.auCoveredEntitlements || [];
                        setFormData({
                          ...formData,
                          auCoveredEntitlements: checked
                            ? [...cur, item]
                            : cur.filter((x: string) => x !== item),
                        });
                      }}
                    />
                    <span>{item}</span>
                  </label>
                ))}
              </div>
            </div>
          )}

          {/* Billing rate for single rate + rate-based billing */}
          {showBillingRate && (
            <div className="grid grid-cols-3 gap-3 pt-2 border-t border-secondary-100">
              <div className="col-span-2">
                <Label className="text-sm font-medium text-accent-700">{billedParty} Billing Rate ({formData.rateType === 'hourly' ? 'per hour' : 'per day'}){isInternalOnBehalf ? '' : ' *'}</Label>
                <Input
                  type="number"
                  step="0.01"
                  value={formData.customerBillingRate}
                  onChange={(e) => setFormData({ ...formData, customerBillingRate: e.target.value, customerBillingRateType: formData.rateType })}
                  placeholder="0.00"
                  className="mt-1 bg-white border-accent-300"
                />
              </div>
              <div className="flex items-end pb-0.5">
                {formData.rate && formData.customerBillingRate && parseFloat(formData.customerBillingRate) > parseFloat(formData.rate) && (
                  <span className="text-xs text-green-700 font-medium">Margin: {formData.currency} {(parseFloat(formData.customerBillingRate) - parseFloat(formData.rate)).toFixed(2)}/{formData.rateType === 'hourly' ? 'hr' : 'day'}</span>
                )}
                {formData.rate && formData.customerBillingRate && parseFloat(formData.customerBillingRate) <= parseFloat(formData.rate) && (
                  <span className="text-xs text-red-600 font-medium">Warning: {billedParty.toLowerCase()} rate ≤ worker rate</span>
                )}
              </div>
              {isInternalOnBehalf && (
                <p className="col-span-3 text-xs text-secondary-500">Optional. The rate SDP charges the business for this worker. Invoices for internal work are not generated automatically.</p>
              )}
            </div>
          )}
          {formData.isForClient && formData.clientBillingType === 'fixed_price' && (
            <p className="text-xs text-secondary-500 pt-2 border-t border-secondary-100">Client billing is fixed price — set in Step 3.</p>
          )}
        </div>
      )}
    </>
  );
}
