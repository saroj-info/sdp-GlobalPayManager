import { Trash2, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "@/components/ui/select";
import {
  normalizeEnteredRate,
  findAwardClassification,
  buildScaledAwardRateLines,
  round2,
} from "@shared/auRateCalculation";
import type { ContractWizardState } from "@/features/contracts/hooks/useContractWizard";

/** Several rates (projects, penalties). */
export function MultipleRateFields({ wizard }: { wizard: ContractWizardState }) {
  const {
    formData, isAuEmployee, auAwardDetails, auMultiBaseInput, setAuMultiBaseInput,
    setProjectRateLines, showBillingRate, auClientRateUpliftEnabled,
    setAuClientRateUpliftEnabled, auClientBaseRate, setAuClientBaseRate, toast,
    statutoryRetirementInfo, projectRateLines, billedParty, isInternalOnBehalf,
  } = wizard;

  return (
    <>
      {formData.rateStructure === 'multiple' && (
        <div className="space-y-3 p-3 bg-white rounded-lg border border-secondary-200">
          {isAuEmployee && formData.auAwardCode && auAwardDetails && formData.rateType === 'hourly' && (
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 p-2.5 rounded-md bg-blue-50 border border-blue-200">
              <div className="flex-1 space-y-1">
                <Label className="text-xs font-semibold text-blue-900">
                  Base Hourly Rate (for penalty rates)
                </Label>
                <p className="text-[11px] text-blue-800/80">
                  Enter your agreed hourly rate (or leave blank to use the award minimum), then click Auto-populate.
                </p>
                <Input
                  type="number"
                  step="0.01"
                  className="h-8 text-xs bg-white max-w-xs"
                  placeholder={formData.auAwardMinHourlyRate || "e.g. 50.00"}
                  value={auMultiBaseInput}
                  onChange={(e) => {
                    const nextVal = e.target.value;
                    setAuMultiBaseInput(nextVal);
                    // Keep the default starter "Standard Rate" line in sync automatically
                    setProjectRateLines((prev) => {
                      if (prev.length === 0) {
                        return [
                          {
                            projectName: "Standard Rate",
                            projectCode: "",
                            rateType: "hourly",
                            rate: nextVal,
                            clientRate: "",
                            currency: formData.currency || "AUD",
                            isDefault: true,
                          },
                        ];
                      }
                      const first = prev[0];
                      if (first.projectName === "Standard Rate" && !first.projectCode) {
                        return [{ ...first, rate: nextVal }, ...prev.slice(1)];
                      }
                      return prev;
                    });
                  }}
                />
                {formData.isForClient && showBillingRate && (
                  <div className="mt-2 space-y-2 rounded-md border border-accent-200 bg-white/80 p-2.5">
                    <label className="flex items-start gap-2 text-xs cursor-pointer">
                      <Checkbox
                        checked={auClientRateUpliftEnabled}
                        onCheckedChange={(checked) =>
                          setAuClientRateUpliftEnabled(Boolean(checked))
                        }
                        data-testid="checkbox-au-client-rate-uplift"
                      />
                      <span>
                        <span className="font-semibold text-secondary-800">
                          Also apply these multipliers to Client Rates
                        </span>
                        <span className="block text-[11px] text-muted-foreground mt-0.5">
                          Optional pricing choice. Uses a separate client base rate and does not change worker pay.
                        </span>
                      </span>
                    </label>
                    {auClientRateUpliftEnabled && (
                      <div className="max-w-xs space-y-1">
                        <Label className="text-[11px]">
                          Client Base Rate (AUD/hr)
                        </Label>
                        <Input
                          type="number"
                          min="0"
                          step="0.01"
                          className="h-8 text-xs"
                          value={auClientBaseRate || formData.customerBillingRate || ''}
                          onChange={(e) => setAuClientBaseRate(e.target.value)}
                          placeholder="Enter agreed client rate"
                        />
                      </div>
                    )}
                  </div>
                )}
              </div>
              <Button
                type="button"
                size="sm"
                className="h-8 text-xs"
                onClick={() => {
                  const entered = parseFloat(
                    auMultiBaseInput || formData.auAwardMinHourlyRate || "0",
                  );
                  if (!Number.isFinite(entered) || entered <= 0) {
                    toast({
                      title: "Enter a reference rate",
                      description: "Enter an hourly rate (or select a classification) first.",
                      variant: "destructive",
                    });
                    return;
                  }
                  const norm = normalizeEnteredRate({
                    enteredRate: entered,
                    rateStatutoryBasis: formData.rateStatutoryBasis || "exclusive",
                    statutoryRatePct: statutoryRetirementInfo.pct,
                    isCasual: formData.employmentType === "casual",
                    casualLoadingIncluded: Boolean(formData.casualLoadingIncluded),
                  });
                  const cls = findAwardClassification(auAwardDetails.classifications, {
                    id: formData.auClassificationId,
                    fixedId: formData.auClassificationFixedId,
                    name: formData.auClassificationName,
                  });
                  const generated = buildScaledAwardRateLines({
                    baseOrdinaryRate: norm.baseOrdinaryRate,
                    employmentType: formData.employmentType,
                    basePayRateId: cls?.basePayRateId ?? null,
                    penalties: auAwardDetails.penalties,
                    awardCode: formData.auAwardCode,
                    classificationName: formData.auClassificationName,
                  });
                  if (generated.length === 0) {
                    toast({
                      title: "No penalty rows found",
                      description: `No ${formData.employmentType === "casual" ? "Casual" : "Full-time / Part-time"} penalty rows were found for ${formData.auAwardCode}.`,
                      variant: "destructive",
                    });
                    return;
                  }
                  const clientBaseRate = parseFloat(
                    auClientBaseRate || formData.customerBillingRate || "0",
                  );
                  if (
                    auClientRateUpliftEnabled &&
                    (!Number.isFinite(clientBaseRate) || clientBaseRate <= 0)
                  ) {
                    toast({
                      title: "Enter a client base rate",
                      description:
                        "The optional client uplift uses a separate Client Base Rate and will not use the worker pay rate.",
                      variant: "destructive",
                    });
                    return;
                  }
                  setProjectRateLines(
                    generated.map((g) => ({
                      projectName: g.projectName,
                      projectCode: g.projectCode,
                      rateType: "hourly",
                      rate: g.rate,
                      clientRate: auClientRateUpliftEnabled
                        ? round2(clientBaseRate * (g.multiplierPct / 100)).toFixed(2)
                        : "",
                      currency: "AUD",
                      isDefault: g.isDefault,
                    })),
                  );
                  toast({
                    title: `Populated ${generated.length} ${formData.employmentType === "casual" ? "Casual" : "Full-time / Part-time"} rate lines`,
                    description: auClientRateUpliftEnabled
                      ? `Worker lines scaled from AUD ${round2(norm.baseOrdinaryRate).toFixed(2)}/hr; client lines scaled from AUD ${round2(clientBaseRate).toFixed(2)}/hr using the same multipliers.`
                      : `Scaled from AUD ${round2(norm.baseOrdinaryRate).toFixed(2)}/hr normalized worker base rate.`,
                  });
                }}
                data-testid="button-autopopulate-au-rates"
              >
                Auto-populate from Award/EBA
              </Button>
            </div>
          )}
          <p className="text-xs text-secondary-600">Define all rates that apply — including penalty rates such as overtime, weekend and public holiday rates. Workers will select the applicable rate on each timesheet entry.</p>
          {projectRateLines.map((prl, idx) => (
            <div key={idx} className={`grid gap-2 items-end bg-secondary-50 p-2 rounded border border-secondary-100 ${showBillingRate ? 'grid-cols-12' : 'grid-cols-10'}`}>
              <div className="col-span-3">
                <Label className="text-xs">Rate Name</Label>
                <Input className="h-8" value={prl.projectName} onChange={(e) => {
                  const u = [...projectRateLines]; u[idx].projectName = e.target.value; setProjectRateLines(u);
                }} placeholder="e.g. Normal, Overtime, Sunday" />
              </div>
              <div className="col-span-2">
                <Label className="text-xs">Worker Rate</Label>
                <Input className="h-8" type="number" step="0.01" value={prl.rate} onChange={(e) => {
                  const u = [...projectRateLines]; u[idx].rate = e.target.value; setProjectRateLines(u);
                }} placeholder="0.00" />
              </div>
              {showBillingRate && (
                <div className="col-span-2">
                  <Label className="text-xs text-accent-700">{billedParty} Rate</Label>
                  <Input className="h-8 border-accent-300" type="number" step="0.01" value={prl.clientRate || ''} onChange={(e) => {
                    const u = [...projectRateLines]; u[idx].clientRate = e.target.value; setProjectRateLines(u);
                  }} placeholder="0.00" />
                </div>
              )}
              <div className="col-span-2">
                <Label className="text-xs">Currency</Label>
                <Select value={prl.currency} onValueChange={(v) => {
                  const u = [...projectRateLines]; u[idx].currency = v; setProjectRateLines(u);
                }}>
                  <SelectTrigger className="h-8"><SelectValue /></SelectTrigger>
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
              <div className="col-span-1 flex items-end justify-end">
                <Button type="button" variant="ghost" size="sm" className="h-8 w-8 p-0" onClick={() => setProjectRateLines(projectRateLines.filter((_: any, i: number) => i !== idx))}>
                  <Trash2 className="h-4 w-4 text-red-600" />
                </Button>
              </div>
            </div>
          ))}
          <Button type="button" variant="outline" size="sm" onClick={() => setProjectRateLines([...projectRateLines, { projectName: '', projectCode: '', rateType: formData.rateType, rate: '', clientRate: '', currency: formData.currency || 'AUD', isDefault: false }])}>
            <Plus className="h-4 w-4 mr-1" />
            Add Rate Line
          </Button>
          {showBillingRate && (
            <p className="text-xs text-secondary-500 mt-1">
              {isInternalOnBehalf
                ? 'Optional. Set the rate SDP charges the business for each line. Invoices for internal work are not generated automatically.'
                : 'Set a client rate per line to charge the correct amount for each rate type (e.g. higher client rate for Sunday work).'}
            </p>
          )}
        </div>
      )}
    </>
  );
}
