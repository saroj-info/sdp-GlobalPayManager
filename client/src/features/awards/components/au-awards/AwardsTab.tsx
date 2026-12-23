import { Plus, RefreshCw, Search, Eye, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "@/components/ui/select";
import { Table, TableHeader, TableRow, TableHead, TableBody, TableCell } from "@/components/ui/table";
import { TabsContent } from "@/components/ui/tabs";
import { FINANCIAL_YEARS, formatDateTime } from "@/features/awards/lib/auAwardsPage";
import type { AuAwardsPageState } from "@/features/awards/hooks/useAuAwardsPage";

/** Tab: awards and enterprise agreements. */
export function AwardsTab({ page }: { page: AuAwardsPageState }) {
  const {
    canMutate, setEbaForm, selectedFy, setEbaModalOpen, setSelectedFy, syncCatalogMutation,
    refreshSyncedMutation, summary, awardSearch, setAwardSearch, awardFilter, setAwardFilter,
    awardsLoading, awardsData, syncingCode, syncAwardMutation, setInspectCode, setInspectFy,
    setPenaltyBasisFilter, setPenaltyClauseFilter, setPenaltyClassFilter, deleteEbaMutation,
  } = page;

  return (
    <TabsContent value="awards" className="space-y-4">
      <Card>
        <CardHeader>
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
            <div>
              <CardTitle>Modern Awards (FWC) &amp; Enterprise Agreements (EBAs)</CardTitle>
              <CardDescription>
                Sync 2026–27+ Fair Work Modern Award rates on demand, or add custom client Enterprise Agreements (EBAs) with their own pay rates, penalties, and allowances.
              </CardDescription>
            </div>
            {canMutate && (
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  variant="default"
                  onClick={() => {
                    setEbaForm((f) => ({ ...f, financialYear: selectedFy }));
                    setEbaModalOpen(true);
                  }}
                  data-testid="button-add-eba"
                >
                  <Plus className="h-4 w-4 mr-2" />
                  Add EBA
                </Button>

                <Select value={selectedFy} onValueChange={setSelectedFy}>
                  <SelectTrigger className="w-32" data-testid="select-fy">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {FINANCIAL_YEARS.map((fy) => (
                      <SelectItem key={fy} value={fy}>
                        FY {fy}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>

                <Button
                  variant="outline"
                  onClick={() => syncCatalogMutation.mutate()}
                  disabled={syncCatalogMutation.isPending}
                  data-testid="button-sync-catalog"
                >
                  <RefreshCw
                    className={`h-4 w-4 mr-2 ${syncCatalogMutation.isPending ? "animate-spin" : ""}`}
                  />
                  Sync Catalog (156)
                </Button>

                <Button
                  variant="outline"
                  onClick={() => refreshSyncedMutation.mutate()}
                  disabled={refreshSyncedMutation.isPending || (summary?.syncedAwards ?? 0) === 0}
                  data-testid="button-refresh-synced"
                >
                  <RefreshCw
                    className={`h-4 w-4 mr-2 ${refreshSyncedMutation.isPending ? "animate-spin" : ""}`}
                  />
                  Refresh Synced ({summary?.syncedAwards ?? 0}) for {selectedFy}
                </Button>
              </div>
            )}
          </div>
        </CardHeader>

        <CardContent className="space-y-4">
          <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
            <div className="relative flex-1 max-w-md">
              <Search className="h-4 w-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <Input
                placeholder="Search by code, award/EBA name, or employer..."
                value={awardSearch}
                onChange={(e) => setAwardSearch(e.target.value)}
                className="pl-9"
                data-testid="input-award-search"
              />
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  ["all", "All"],
                  ["modern_award", "Modern Awards"],
                  ["eba", "EBAs"],
                  ["synced", "Synced / Active"],
                  ["verified", "Verified"],
                ] as const
              ).map(([val, label]) => (
                <Button
                  key={val}
                  size="sm"
                  variant={awardFilter === val ? "default" : "outline"}
                  onClick={() => setAwardFilter(val)}
                >
                  {label}
                </Button>
              ))}
            </div>
          </div>

          <div className="rounded-md border overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-32">Code</TableHead>
                  <TableHead className="w-32">Type</TableHead>
                  <TableHead>Instrument Name</TableHead>
                  <TableHead>Active FYs</TableHead>
                  <TableHead className="text-right">Stored Rows</TableHead>
                  <TableHead>Verification</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {awardsLoading ? (
                  <TableRow>
                    <TableCell colSpan={7} className="text-center py-8 text-muted-foreground">
                      Loading awards &amp; EBAs...
                    </TableCell>
                  </TableRow>
                ) : (awardsData?.awards?.length ?? 0) === 0 ? (
                  <TableRow>
                    <TableCell colSpan={7} className="text-center py-8 text-muted-foreground">
                      No instruments match this filter. Sync the Fair Work catalog or click "Add EBA".
                    </TableCell>
                  </TableRow>
                ) : (
                  awardsData!.awards.map((award) => {
                    const isEba = award.instrumentType === "eba";
                    const isSynced = isEba || Boolean(award.lastSyncedAt);
                    const isRowSyncing = syncingCode === award.code && syncAwardMutation.isPending;
                    return (
                      <TableRow key={award.code}>
                        <TableCell className="font-mono font-medium">{award.code}</TableCell>
                        <TableCell>
                          {isEba ? (
                            <Badge className="bg-indigo-600 hover:bg-indigo-700 text-white whitespace-nowrap">
                              EBA
                            </Badge>
                          ) : (
                            <Badge variant="secondary" className="whitespace-nowrap">
                              Modern Award
                            </Badge>
                          )}
                        </TableCell>
                        <TableCell>
                          <div className="font-medium">{award.name}</div>
                          {isEba ? (
                            <div className="text-xs text-muted-foreground">
                              {[
                                award.ebaEmployerName && `Employer: ${award.ebaEmployerName}`,
                                award.ebaAgreementId && `FWC ID: ${award.ebaAgreementId}`,
                              ]
                                .filter(Boolean)
                                .join(" · ") || "Custom Enterprise Agreement"}
                            </div>
                          ) : award.lastSyncedAt ? (
                            <div className="text-xs text-muted-foreground">
                              Last synced {formatDateTime(award.lastSyncedAt)}
                            </div>
                          ) : null}
                        </TableCell>
                        <TableCell>
                          {award.syncedFinancialYears?.length ? (
                            <div className="flex flex-wrap gap-1">
                              {award.syncedFinancialYears.map((fy) => (
                                <Badge key={fy} variant="secondary">
                                  {fy}
                                </Badge>
                              ))}
                            </div>
                          ) : (
                            <span className="text-xs text-muted-foreground">Header only</span>
                          )}
                        </TableCell>
                        <TableCell className="text-right text-xs">
                          {isSynced ? (
                            <div>
                              <span className="font-medium">{award.classificationCount}</span> rates ·{" "}
                              <span className="font-medium">{award.penaltyCount}</span> pen ·{" "}
                              <span className="font-medium">{award.allowanceCount}</span> alw
                            </div>
                          ) : (
                            <span className="text-muted-foreground">—</span>
                          )}
                        </TableCell>
                        <TableCell>
                          {!isSynced ? (
                            <Badge variant="outline">Not synced</Badge>
                          ) : award.ratesVerified ? (
                            <Badge className="bg-emerald-600 hover:bg-emerald-700 text-white">
                              Rates Verified
                            </Badge>
                          ) : (
                            <Badge variant="outline" className="border-amber-500 text-amber-700">
                              Needs Review
                            </Badge>
                          )}
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            {isSynced && (
                              <Button
                                size="sm"
                                variant={isEba ? "default" : "outline"}
                                onClick={() => {
                                  setInspectCode(award.code);
                                  setInspectFy(award.latestSyncedFy ?? undefined);
                                  setPenaltyBasisFilter("all");
                                  setPenaltyClauseFilter("ALL");
                                  setPenaltyClassFilter("ALL");
                                }}
                              >
                                <Eye className="h-3.5 w-3.5 mr-1" />
                                {isEba ? "Manage Rates" : "Inspect"}
                              </Button>
                            )}
                            {canMutate && !isEba && (
                              <Button
                                size="sm"
                                variant={isSynced ? "outline" : "default"}
                                disabled={syncAwardMutation.isPending}
                                onClick={() => syncAwardMutation.mutate(award.code)}
                                data-testid={`button-sync-${award.code}`}
                              >
                                <RefreshCw
                                  className={`h-3.5 w-3.5 mr-1 ${isRowSyncing ? "animate-spin" : ""}`}
                                />
                                {isSynced ? `Re-sync ${selectedFy}` : `Sync ${selectedFy}`}
                              </Button>
                            )}
                            {canMutate && isEba && (
                              <Button
                                size="icon"
                                variant="ghost"
                                title="Delete Enterprise Agreement"
                                onClick={() => {
                                  if (window.confirm(`Delete Enterprise Agreement ${award.code} and all its stored rates?`)) {
                                    deleteEbaMutation.mutate(award.code);
                                  }
                                }}
                              >
                                <Trash2 className="h-4 w-4 text-red-600" />
                              </Button>
                            )}
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>
    </TabsContent>
  );
}
