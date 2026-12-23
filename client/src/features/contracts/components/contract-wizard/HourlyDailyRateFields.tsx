import { AlertTriangle, InfoIcon } from "lucide-react";
import { Label } from "@/components/ui/label";
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "@/components/ui/select";
import { type RateStatutoryBasis, normalizeEnteredRate, round2 } from "@shared/auRateCalculation";
import type { ContractWizardState } from "@/features/contracts/hooks/useContractWizard";
import { SingleRateFields } from "./SingleRateFields";
import { MultipleRateFields } from "./MultipleRateFields";

/** Rates of an hourly or daily contract. */
export function HourlyDailyRateFields({ wizard }: { wizard: ContractWizardState }) {
  const {
    formData, isAuEmployee, setFormData, statutoryRetirementInfo, auMultiBaseInput,
    projectRateLines,
  } = wizard;

  return (
    <>
      {(formData.rateType === 'hourly' || formData.rateType === 'daily') && (
        <div className="space-y-4">
          {/* Statutory basis (excl vs incl super) + AU casual loading. Only the AU award
              engine reads these, so other contracts do not show them. */}
          {isAuEmployee && (
          <div className="p-3 bg-slate-50 rounded-lg border border-secondary-200 space-y-2.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
              <div>
                <Label className="text-xs font-semibold text-secondary-800">
                  Rate Statutory Basis (Global)
                </Label>
                <Select
                  value={formData.rateStatutoryBasis || 'exclusive'}
                  onValueChange={(val) =>
                    setFormData({ ...formData, rateStatutoryBasis: val as RateStatutoryBasis })
                  }
                >
                  <SelectTrigger className="mt-1 h-8 text-xs bg-white" data-testid="select-rate-statutory-basis">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="exclusive">
                      Excludes {statutoryRetirementInfo.label}
                      {statutoryRetirementInfo.pct > 0 ? ` (${statutoryRetirementInfo.pct}%)` : ''}
                    </SelectItem>
                    <SelectItem value="inclusive">
                      Includes {statutoryRetirementInfo.label}
                      {statutoryRetirementInfo.pct > 0 ? ` (${statutoryRetirementInfo.pct}%)` : ''}
                    </SelectItem>
                  </SelectContent>
                </Select>
              </div>

            </div>

            {/* Live Normalized Pay Breakdown & Award Minimum Check (hourly) */}
            {formData.rateType === 'hourly' && (() => {
              const rawInput =
                formData.rateStructure === 'multiple'
                  ? parseFloat(auMultiBaseInput || projectRateLines[0]?.rate || formData.rate || '0')
                  : parseFloat(formData.rate || '0');
              if (!Number.isFinite(rawInput) || rawInput <= 0) return null;
              const norm = normalizeEnteredRate({
                enteredRate: rawInput,
                rateStatutoryBasis: formData.rateStatutoryBasis || 'exclusive',
                statutoryRatePct: statutoryRetirementInfo.pct,
                isCasual: isAuEmployee && formData.employmentType === 'casual',
                casualLoadingIncluded: Boolean(formData.casualLoadingIncluded),
              });
              const awardMinBase = parseFloat(formData.auAwardMinHourlyRate || '0');
              const belowAward =
                isAuEmployee &&
                awardMinBase > 0 &&
                round2(norm.baseOrdinaryRate) < round2(awardMinBase);

              return (
                <div className="pt-2 border-t border-secondary-200 space-y-1.5 text-xs">
                  <div className="flex flex-wrap gap-x-4 gap-y-1 text-secondary-700">
                    <span>
                      <strong>Wage ex {statutoryRetirementInfo.label}:</strong>{' '}
                      {formData.currency} {round2(norm.wageExStatutory).toFixed(2)}/hr
                    </span>
                    {isAuEmployee && (
                      <span>
                        <strong>Normalized Base Rate:</strong> AUD {round2(norm.baseOrdinaryRate).toFixed(2)}/hr
                      </span>
                    )}
                    {norm.casualOrdinaryRate !== null && (
                      <span>
                        <strong>Casual Ordinary (125%):</strong> AUD {round2(norm.casualOrdinaryRate).toFixed(2)}/hr
                      </span>
                    )}
                  </div>
                  {belowAward && (
                    <div className="flex items-center gap-1.5 text-red-700 bg-red-50 border border-red-200 rounded px-2 py-1">
                      <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                      <span>
                        Normalized base rate (AUD {round2(norm.baseOrdinaryRate).toFixed(2)}/hr) is below the {formData.auAwardCode} minimum base rate (AUD {round2(awardMinBase).toFixed(2)}/hr).
                      </span>
                    </div>
                  )}
                </div>
              );
            })()}
          </div>
          )}

          {/* Single Rate: worker rate + optional client rate */}
          <SingleRateFields wizard={wizard} />

          {/* Multiple Rate Lines table */}
          <MultipleRateFields wizard={wizard} />

          {/* Remuneration note — SDP will configure after submission */}
          <div className="p-3 bg-blue-50 border border-blue-200 rounded-lg text-sm text-blue-800 flex items-start gap-2">
            <InfoIcon className="h-4 w-4 mt-0.5 shrink-0" />
            <span>Remuneration breakdown (base pay, allowances, superannuation) will be configured by SDP after contract submission and before the contract is issued to the worker.</span>
          </div>
        </div>
      )}
    </>
  );
}
