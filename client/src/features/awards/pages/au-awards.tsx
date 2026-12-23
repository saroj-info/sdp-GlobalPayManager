import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { AlertCircle, Calendar, History, Scale, SlidersHorizontal } from "lucide-react";
import { PayInterpretationRulesPanel } from "@/features/awards/components/PayInterpretationRulesPanel";
import { useAuAwardsPage } from "@/features/awards/hooks/useAuAwardsPage";
import { AwardSummaryCards } from "@/features/awards/components/au-awards/AwardSummaryCards";
import { AwardsTab } from "@/features/awards/components/au-awards/AwardsTab";
import { HolidaysTab } from "@/features/awards/components/au-awards/HolidaysTab";
import { SyncHistoryTab } from "@/features/awards/components/au-awards/SyncHistoryTab";
import { AwardDetailsDialog } from "@/features/awards/components/au-awards/AwardDetailsDialog";
import { HolidayDialog } from "@/features/awards/components/au-awards/HolidayDialog";
import { EbaDialog } from "@/features/awards/components/au-awards/EbaDialog";

export default function AuAwardsPage() {
  const page = useAuAwardsPage();
  const { userLoading, isSdp, summary, awardsData } = page;


  if (userLoading) {
    return <div className="p-6 text-sm text-muted-foreground">Loading...</div>;
  }

  if (!isSdp) {
    return (
      <div className="p-6">
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" />
          <AlertDescription>
            Access restricted. Only SDP internal staff can manage Australian Modern Awards and public holidays.
          </AlertDescription>
        </Alert>
      </div>
    );
  }

  const totalStoredRows =
    (summary?.storedClassifications ?? 0) +
    (summary?.storedPenalties ?? 0) +
    (summary?.storedAllowances ?? 0);

  return (
    <div className="p-6 space-y-6">
      {summary && !summary.fwcApiConfigured && (
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" />
          <AlertDescription>
            Fair Work Commission API key is not configured. Add FWC_API_PRIMARY_KEY in workspace secrets to sync awards.
          </AlertDescription>
        </Alert>
      )}

      {/* Summary KPI cards */}
      <AwardSummaryCards page={page} totalStoredRows={totalStoredRows} />

      <Tabs defaultValue="awards" className="space-y-4">
        <TabsList>
          <TabsTrigger value="awards" className="gap-1.5">
            <Scale className="h-4 w-4" />
            Awards &amp; EBAs
          </TabsTrigger>
          <TabsTrigger value="rules" className="gap-1.5">
            <SlidersHorizontal className="h-4 w-4" />
            Interpretation Rules
          </TabsTrigger>
          <TabsTrigger value="holidays" className="gap-1.5">
            <Calendar className="h-4 w-4" />
            Public Holidays (AU)
          </TabsTrigger>
          <TabsTrigger value="logs" className="gap-1.5">
            <History className="h-4 w-4" />
            Sync History
          </TabsTrigger>
        </TabsList>

        {/* ── TAB 1: AWARDS & EBAs ── */}
        <AwardsTab page={page} />

        {/* ── TAB 2: PUBLIC HOLIDAYS ── */}
        <HolidaysTab page={page} />

        {/* ── TAB 3: SYNC HISTORY ── */}
        <SyncHistoryTab page={page} />

        {/* ── TAB: INTERPRETATION RULES ── */}
        <TabsContent value="rules" className="space-y-4">
          <PayInterpretationRulesPanel
            countryCode="AU"
            availableAwards={(awardsData?.awards || [])
              .filter((a) => a.lastSyncedAt || a.instrumentType === "eba")
              .map((a) => ({ code: a.code, name: a.name }))}
          />
        </TabsContent>
      </Tabs>

      {/* ── AWARD INSPECT DIALOG ── */}
      <AwardDetailsDialog page={page} />

      {/* ── ADD / EDIT PUBLIC HOLIDAY MODAL ── */}
      <HolidayDialog page={page} />

      {/* ── CREATE ENTERPRISE AGREEMENT (EBA) MODAL ── */}
      <EbaDialog page={page} />
    </div>
  );
}
