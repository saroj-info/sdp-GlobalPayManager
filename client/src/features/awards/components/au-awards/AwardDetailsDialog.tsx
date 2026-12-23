import { ExternalLink, CheckCircle2, SlidersHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "@/components/ui/select";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { PayInterpretationRulesPanel } from "@/features/awards/components/PayInterpretationRulesPanel";
import type { AuAwardsPageState } from "@/features/awards/hooks/useAuAwardsPage";
import { AwardRatesTab } from "./AwardRatesTab";
import { AwardPenaltiesTab } from "./AwardPenaltiesTab";
import { AwardAllowancesTab } from "./AwardAllowancesTab";

/** One award: rates, penalties, allowances and rules. */
export function AwardDetailsDialog({ page }: { page: AuAwardsPageState }) {
  const {
    inspectCode, setInspectCode, inspectData, canMutate, inspectFy, setInspectFy,
    verifyAwardMutation, inspectLoading,
  } = page;

  return (
    <Dialog open={Boolean(inspectCode)} onOpenChange={(open) => !open && setInspectCode(null)}>
      <DialogContent className="max-w-5xl max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center justify-between gap-4 pr-6">
            <span>
              {inspectData?.award?.code} — {inspectData?.award?.name}
            </span>
            {inspectData?.award?.fwcUrl && (
              <a
                href={inspectData.award.fwcUrl}
                target="_blank"
                rel="noreferrer"
                className="text-xs font-normal text-blue-600 hover:underline inline-flex items-center gap-1"
              >
                Official FWC Award <ExternalLink className="h-3.5 w-3.5" />
              </a>
            )}
          </DialogTitle>
          <DialogDescription className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <span>
              Synced FY: <strong>{inspectData?.financialYear ?? "—"}</strong> · Adult rates
            </span>
            {canMutate && inspectData?.award && (
              <div className="flex items-center gap-2">
                {inspectData.award.syncedFinancialYears.length > 1 && (
                  <Select value={inspectFy} onValueChange={setInspectFy}>
                    <SelectTrigger className="w-32 h-8">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {inspectData.award.syncedFinancialYears.map((fy) => (
                        <SelectItem key={fy} value={fy}>
                          FY {fy}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
                <Button
                  size="sm"
                  variant={inspectData.award.ratesVerified ? "outline" : "default"}
                  onClick={() =>
                    verifyAwardMutation.mutate({
                      code: inspectData.award.code,
                      verified: !inspectData.award.ratesVerified,
                    })
                  }
                  disabled={verifyAwardMutation.isPending}
                >
                  <CheckCircle2 className="h-4 w-4 mr-1.5" />
                  {inspectData.award.ratesVerified ? "Clear Verification" : "Mark Rates Verified"}
                </Button>
              </div>
            )}
          </DialogDescription>
        </DialogHeader>

        {inspectLoading ? (
          <div className="py-8 text-center text-sm text-muted-foreground">Loading stored award rates...</div>
        ) : inspectData ? (
          <Tabs defaultValue="rates" className="mt-2">
            <TabsList>
              <TabsTrigger value="rates">
                Classifications & Pay Rates ({inspectData.classifications.length})
              </TabsTrigger>
              <TabsTrigger value="penalties">
                Penalties & Overtime ({inspectData.penalties.length})
              </TabsTrigger>
              <TabsTrigger value="allowances">
                Allowances ({inspectData.allowances.length})
              </TabsTrigger>
              <TabsTrigger value="rules" className="gap-1">
                <SlidersHorizontal className="h-3.5 w-3.5" />
                Interpretation Rules
              </TabsTrigger>
            </TabsList>

            <AwardRatesTab page={page} inspectData={inspectData} />

            <AwardPenaltiesTab page={page} inspectData={inspectData} />

            <AwardAllowancesTab page={page} inspectData={inspectData} />

            <TabsContent value="rules" className="mt-3">
              <PayInterpretationRulesPanel
                countryCode="AU"
                instrumentCode={inspectData.award.code}
                instrumentName={inspectData.award.name}
              />
            </TabsContent>
          </Tabs>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
