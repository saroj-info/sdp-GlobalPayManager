import { Scale, Database, Calendar, ShieldCheck } from "lucide-react";
import { Card, CardHeader, CardDescription, CardTitle, CardContent } from "@/components/ui/card";
import type { AuAwardsPageState } from "@/features/awards/hooks/useAuAwardsPage";

export function AwardSummaryCards({ page, totalStoredRows }: { page: AuAwardsPageState; totalStoredRows: number }) {
  const { summary, selectedFy } = page;

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
      <Card>
        <CardHeader className="pb-2">
          <CardDescription className="flex items-center gap-1.5">
            <Scale className="h-4 w-4 text-blue-600" />
            Awards &amp; EBAs
          </CardDescription>
          <CardTitle className="text-2xl">
            {(summary?.totalAwards ?? 0) + (summary?.totalEbas ?? 0)}
          </CardTitle>
        </CardHeader>
        <CardContent className="text-xs text-muted-foreground">
          {summary?.totalAwards ?? 0} Modern Awards ({summary?.syncedAwards ?? 0} synced) ·{" "}
          {summary?.totalEbas ?? 0} EBAs
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-2">
          <CardDescription className="flex items-center gap-1.5">
            <Database className="h-4 w-4 text-emerald-600" />
            Stored Award Rows (2026–27+)
          </CardDescription>
          <CardTitle className="text-2xl">{totalStoredRows.toLocaleString()}</CardTitle>
        </CardHeader>
        <CardContent className="text-xs text-muted-foreground">
          {summary?.storedClassifications ?? 0} pay rates · {summary?.storedPenalties ?? 0} penalties ·{" "}
          {summary?.storedAllowances ?? 0} allowances
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-2">
          <CardDescription className="flex items-center gap-1.5">
            <Calendar className="h-4 w-4 text-orange-600" />
            AU Public Holidays
          </CardDescription>
          <CardTitle className="text-2xl">{summary?.totalPublicHolidays ?? 0}</CardTitle>
        </CardHeader>
        <CardContent className="text-xs text-muted-foreground">
          {summary?.verifiedPublicHolidays ?? 0} verified across all 8 states & territories
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-2">
          <CardDescription className="flex items-center gap-1.5">
            <ShieldCheck className="h-4 w-4 text-indigo-600" />
            FWC MAPD API Status
          </CardDescription>
          <CardTitle className="text-2xl">
            {summary?.fwcApiConfigured ? "Connected" : "Missing Key"}
          </CardTitle>
        </CardHeader>
        <CardContent className="text-xs text-muted-foreground">
          Adult rates only by default · FY {selectedFy}
        </CardContent>
      </Card>
    </div>
  );
}
