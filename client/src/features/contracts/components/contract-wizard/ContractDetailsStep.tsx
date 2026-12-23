import { Trash2, Plus } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "@/components/ui/select";
import { AuAwardSelectorSection } from "@/features/awards/components/AuAwardSelectorSection";
import { BillingTermsCard } from "@/features/contracts/components/contract-wizard/BillingTermsCard";
import {
  CustomerInvoicingCard,
} from "@/features/contracts/components/contract-wizard/CustomerInvoicingCard";
import type { ContractWizardState } from "@/features/contracts/hooks/useContractWizard";
import { RoleInformationSection } from "./RoleInformationSection";
import { PayStructureCard } from "./PayStructureCard";
import { PurchaseOrdersCard } from "./PurchaseOrdersCard";
import { EmployingEntityCard } from "./EmployingEntityCard";
import { TimesheetRequirementsCard } from "./TimesheetRequirementsCard";

/** Step 4: role, pay, purchase orders, employer, timesheets and signing. */
export function ContractDetailsStep({ wizard }: { wizard: ContractWizardState }) {
  const {
    formData, setFormData, isAuEmployee, auAutoStateSource, isSdpAdmin, setAuAwardDetails,
    projectRateLines, setProjectRateLines, toast, tierDiscountLines, tierEffectiveDate, editMode,
    isTierPast, setTierDiscountLines, setStep, onOpenChange, user, createContractMutation,
    shouldGoToStep5, invoicingChoiceComplete, termsSatisfied, finalStepBlockedReason,
    validateStep4,
  } = wizard;

  return (
    <>
      {/* Role Information */}
      <RoleInformationSection wizard={wizard} />

      {/* Australian Modern Award / EBA & Work State — placed right above Pay Structure */}
      {isAuEmployee && (
        <AuAwardSelectorSection
          auAwardCode={formData.auAwardCode}
          auAwardFy={formData.auAwardFy}
          auClassificationId={formData.auClassificationId}
          auClassificationFixedId={formData.auClassificationFixedId}
          auClassificationName={formData.auClassificationName}
          auWorkState={formData.auWorkState}
          auRateMode={formData.auRateMode}
          employmentType={formData.employmentType}
          autoStateSource={auAutoStateSource}
          isSdpAdmin={isSdpAdmin}
          onDetailsLoaded={setAuAwardDetails}
          onChange={(patch) => {
            setFormData((prev) => {
              const next = { ...prev, ...patch };
              // Ensure Pay Mode is hourly when an Award/EBA rate arrangement is selected
              if (patch.rateStructure && prev.rateType === 'annual') {
                next.rateType = 'hourly';
              }
              return next;
            });
            if (patch.rateStructure === 'multiple' && projectRateLines.length === 0) {
              setProjectRateLines([
                {
                  projectName: 'Standard Rate',
                  projectCode: '',
                  rateType: formData.rateType === 'daily' ? 'daily' : 'hourly',
                  rate: formData.rate || '',
                  clientRate: '',
                  currency: formData.currency || 'AUD',
                  isDefault: true,
                },
              ]);
            }
          }}
        />
      )}

      {/* Keep AU casual loading visible independently of internal/client billing selections */}
      {isAuEmployee && formData.employmentType === 'casual' && (
        <div className="flex items-start gap-2 rounded-lg border border-blue-200 bg-blue-50/50 p-3">
          <Checkbox
            id="au-casual-loading-included"
            checked={Boolean(formData.casualLoadingIncluded)}
            onCheckedChange={(v) =>
              setFormData((prev) => ({
                ...prev,
                casualLoadingIncluded: Boolean(v),
              }))
            }
            data-testid="checkbox-casual-loading-included"
          />
          <div className="space-y-0.5">
            <Label
              htmlFor="au-casual-loading-included"
              className="cursor-pointer text-xs font-semibold text-secondary-800"
            >
              Entered worker rate already includes 25% casual loading
            </Label>
            <p className="text-[11px] text-muted-foreground">
              This setting applies to the worker&apos;s pay rate whether the work is internal or for a host client.
            </p>
          </div>
        </div>
      )}

      {/* Pay Rate Structure */}
      <PayStructureCard wizard={wizard} />

      {/* Purchase Orders / SOW */}
      <PurchaseOrdersCard wizard={wizard} />

      {/* Tier Discounts — client-work only */}
      {formData.isForClient && (
        <Card className="bg-secondary-50 border border-secondary-200">
          <CardContent className="p-4">
            <div className="flex items-center gap-2">
              <h4 className="font-medium text-secondary-900">Tier Discount</h4>
              <span className="text-xs text-secondary-500">(optional)</span>
            </div>
            <p className="text-xs text-secondary-600 mt-1">
              Reduce the host-client invoice after the contract has run for a number of months.
              Worker pay and SDP fees are not affected.
            </p>
            <div className="mt-3 space-y-3">
              {tierDiscountLines.map((t: any, idx: number) => {
                const eff = tierEffectiveDate(t.monthsAfterStart);
                const locked = editMode && t.existing && isTierPast(t.monthsAfterStart);
                return (
                  <div key={idx} className="grid grid-cols-12 gap-2 items-end bg-white p-2 rounded border border-secondary-100">
                    <div className="col-span-3">
                      <Label className="text-xs">After (months)</Label>
                      <Input className="h-8" type="number" min="1" step="1" disabled={locked}
                        value={t.monthsAfterStart}
                        onChange={(e) => { const u = [...tierDiscountLines]; u[idx] = { ...u[idx], monthsAfterStart: e.target.value, existing: false }; setTierDiscountLines(u); }}
                        placeholder="e.g. 3" />
                    </div>
                    <div className="col-span-3">
                      <Label className="text-xs">Discount %</Label>
                      <Input className="h-8" type="number" min="0.01" max="100" step="0.01" disabled={locked}
                        value={t.discountPercent}
                        onChange={(e) => { const u = [...tierDiscountLines]; u[idx] = { ...u[idx], discountPercent: e.target.value, existing: false }; setTierDiscountLines(u); }}
                        placeholder="e.g. 10" />
                    </div>
                    <div className="col-span-5 pb-1.5 flex items-center gap-2">
                      {eff && <span className="text-xs text-secondary-600">Effective {eff.toISOString().split('T')[0]}</span>}
                      {locked && <Badge variant="outline" className="text-[10px] h-4 px-1.5">Active</Badge>}
                      {!locked && eff && eff <= new Date() && (
                        <span className="text-[10px] text-red-600">Date already passed</span>
                      )}
                    </div>
                    <div className="col-span-1 flex items-end justify-end">
                      <Button type="button" variant="ghost" size="sm" className="h-8 w-8 p-0"
                        onClick={() => setTierDiscountLines(tierDiscountLines.filter((_: any, i: number) => i !== idx))}>
                        <Trash2 className="h-4 w-4 text-red-600" />
                      </Button>
                    </div>
                  </div>
                );
              })}
              <Button type="button" variant="outline" size="sm"
                onClick={() => setTierDiscountLines([...tierDiscountLines, { monthsAfterStart: '', discountPercent: '' }])}>
                <Plus className="h-4 w-4 mr-1" />
                Add Tier
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* SDP Entity / Employing entity. When the business has an approved
          entity in the Work Location's country, this is where the employer
          is chosen (SDP or the business); otherwise SDP's entity, read-only. */}
      <EmployingEntityCard wizard={wizard} />

      {/* Timesheet Requirements */}
      <TimesheetRequirementsCard wizard={wizard} />

      {/* Notice Period */}
      <Card className="bg-secondary-50">
        <CardContent className="p-4">
          <h4 className="font-medium text-secondary-900 mb-4">Notice Period</h4>
          <div>
            <Label htmlFor="noticePeriodDays">Notice Period (Days)</Label>
            <Input
              id="noticePeriodDays"
              data-testid="input-notice-period-days"
              type="number"
              min="0"
              value={formData.noticePeriodDays}
              onChange={(e) => setFormData({ ...formData, noticePeriodDays: parseInt(e.target.value) || 0 })}
            />
            <p className="text-sm text-secondary-600 mt-2">
              Either party may terminate this agreement by giving this many days notice
            </p>
          </div>
        </CardContent>
      </Card>

      {/* Timesheet Approver — only relevant when timesheets are required */}
      {formData.requiresTimesheet && (
        <Card className="bg-secondary-50">
          <CardContent className="p-4">
            <h4 className="font-medium text-secondary-900 mb-4">Timesheet Approver</h4>
            <div>
              <Label htmlFor="timesheetApproverRole">Who approves submitted timesheets?</Label>
              <Select
                value={formData.timesheetApproverRole || 'business'}
                onValueChange={(v) => setFormData({ ...formData, timesheetApproverRole: v })}
              >
                <SelectTrigger id="timesheetApproverRole" data-testid="select-timesheet-approver" className="mt-1 bg-white">
                  <SelectValue placeholder="Select approver" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="sdp">SDP (Service Delivery Provider)</SelectItem>
                  <SelectItem value="business">Employing Business</SelectItem>
                  {formData.isForClient && <SelectItem value="host_client">Host Client</SelectItem>}
                </SelectContent>
              </Select>
              <p className="text-sm text-secondary-600 mt-2">
                Only the selected role will be able to approve or reject timesheets submitted on this contract.
              </p>
            </div>
          </CardContent>
        </Card>
      )}

      <CustomerInvoicingCard wizard={wizard} />

      <BillingTermsCard wizard={wizard} />

      {/* Actions */}
      <div className="flex justify-between">
        <Button
          type="button"
          variant="outline"
          onClick={() => setStep(3)}
        >
          Back to Billing Setup
        </Button>
        <div className="space-x-3">
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
          >
            Cancel
          </Button>
          <Button
            type={
              (user as any)?.userType === 'sdp_internal' || 
              (formData.employmentType === 'contractor' && !formData.contractorCompliance)
                ? 'button' 
                : 'submit'
            }
            disabled={createContractMutation.isPending || (!shouldGoToStep5 && (!invoicingChoiceComplete || !termsSatisfied))}
            title={shouldGoToStep5 ? undefined : finalStepBlockedReason}
            onClick={
              (user as any)?.userType === 'sdp_internal' ||
              (formData.employmentType === 'contractor' && !formData.contractorCompliance)
                ? (e) => {
                    e.preventDefault();
                    const err = validateStep4();
                    if (err) {
                      toast({ title: "Error", description: err, variant: "destructive" });
                      return;
                    }
                    setStep(5);
                  }
                : undefined
            }
          >
            {createContractMutation.isPending ? 'Creating...' : 
             (user as any)?.userType === 'sdp_internal' || 
             (formData.employmentType === 'contractor' && !formData.contractorCompliance)
               ? (formData.signingMode === 'acknowledgment' ? 'Continue to Review' : 'Continue to Contract Generation')
               : 'Create Contract'}
          </Button>
        </div>
      </div>
    </>
  );
}
