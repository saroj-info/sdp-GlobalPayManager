import { Plus, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "@/components/ui/select";
import { Table, TableHeader, TableRow, TableHead, TableBody, TableCell } from "@/components/ui/table";
import { TabsContent } from "@/components/ui/tabs";
import { formatMoney } from "@/features/awards/lib/auAwardsPage";
import type { AuAwardsPageState } from "@/features/awards/hooks/useAuAwardsPage";

export function AwardPenaltiesTab({
  page,
  inspectData,
}: {
  page: AuAwardsPageState;
  inspectData: NonNullable<AuAwardsPageState["inspectData"]>;
}) {
  const {
    canMutate, ebaPenForm, setEbaPenForm, addEbaPenMutation, penaltyBasisFilter,
    setPenaltyBasisFilter, setPenaltyClauseFilter, penaltyBasisCounts, penaltyClauseFilter,
    penaltyClauseOptions, penaltyClassFilter, setPenaltyClassFilter, filteredPenalties,
    classificationNameByBaseRateId, deleteEbaPenMutation,
  } = page;

  return (
    <TabsContent value="penalties" className="mt-3 space-y-3">
      {canMutate && inspectData.award.instrumentType === "eba" && (
        <div className="p-3 rounded-md border bg-muted/30 space-y-2">
          <div className="text-xs font-semibold">Add EBA Penalty / Overtime Rate</div>
          <div className="grid grid-cols-1 sm:grid-cols-6 gap-2">
            <Select
              value={ebaPenForm.employmentBasis}
              onValueChange={(v) =>
                setEbaPenForm((f) => ({
                  ...f,
                  employmentBasis: v as "casual" | "full_part_time" | "all",
                }))
              }
            >
              <SelectTrigger className="h-8 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="casual">Casual</SelectItem>
                <SelectItem value="full_part_time">Full-time / Part-time</SelectItem>
                <SelectItem value="all">All</SelectItem>
              </SelectContent>
            </Select>
            <Input
              placeholder="Clause / category"
              value={ebaPenForm.clauseDescription}
              onChange={(e) => setEbaPenForm((f) => ({ ...f, clauseDescription: e.target.value }))}
              className="h-8 text-xs"
            />
            <Input
              placeholder="Penalty (e.g. Saturday)"
              value={ebaPenForm.penaltyDescription}
              onChange={(e) => setEbaPenForm((f) => ({ ...f, penaltyDescription: e.target.value }))}
              className="h-8 text-xs"
            />
            <Input
              type="number"
              step="0.5"
              placeholder="Rate % (e.g. 150)"
              value={ebaPenForm.rate}
              onChange={(e) => setEbaPenForm((f) => ({ ...f, rate: e.target.value }))}
              className="h-8 text-xs"
            />
            <Input
              type="number"
              step="0.01"
              placeholder="$/hr (optional)"
              value={ebaPenForm.penaltyCalculatedValue}
              onChange={(e) =>
                setEbaPenForm((f) => ({ ...f, penaltyCalculatedValue: e.target.value }))
              }
              className="h-8 text-xs"
            />
            <Button
              size="sm"
              className="h-8"
              disabled={
                addEbaPenMutation.isPending ||
                !ebaPenForm.clauseDescription.trim() ||
                !ebaPenForm.penaltyDescription.trim()
              }
              onClick={() => addEbaPenMutation.mutate()}
            >
              <Plus className="h-3.5 w-3.5 mr-1" />
              Add
            </Button>
          </div>
        </div>
      )}
      <div className="flex flex-col gap-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <Button
            size="sm"
            variant={penaltyBasisFilter === "all" ? "default" : "outline"}
            onClick={() => {
              setPenaltyBasisFilter("all");
              setPenaltyClauseFilter("ALL");
            }}
            data-testid="filter-penalty-all"
          >
            All ({penaltyBasisCounts.total})
          </Button>
          <Button
            size="sm"
            variant={penaltyBasisFilter === "casual" ? "default" : "outline"}
            onClick={() => {
              setPenaltyBasisFilter("casual");
              setPenaltyClauseFilter("ALL");
            }}
            data-testid="filter-penalty-casual"
          >
            Casual ({penaltyBasisCounts.casual})
          </Button>
          <Button
            size="sm"
            variant={penaltyBasisFilter === "full_part_time" ? "default" : "outline"}
            onClick={() => {
              setPenaltyBasisFilter("full_part_time");
              setPenaltyClauseFilter("ALL");
            }}
            data-testid="filter-penalty-ftpt"
          >
            Full-time / Part-time · Perm &amp; Fixed-Term ({penaltyBasisCounts.fullPartTime})
          </Button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <Select value={penaltyClauseFilter} onValueChange={setPenaltyClauseFilter}>
            <SelectTrigger className="h-8 text-xs">
              <SelectValue placeholder="Filter by clause category" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">All clause categories</SelectItem>
              {penaltyClauseOptions.map((clause) => (
                <SelectItem key={clause} value={clause}>
                  {clause}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select value={penaltyClassFilter} onValueChange={setPenaltyClassFilter}>
            <SelectTrigger className="h-8 text-xs">
              <SelectValue placeholder="Filter by classification" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">All classifications</SelectItem>
              {inspectData.classifications
                .filter((c) => Boolean(c.basePayRateId))
                .map((c) => (
                  <SelectItem key={c.id} value={c.basePayRateId!}>
                    {c.classification}
                  </SelectItem>
                ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="rounded-md border max-h-[45vh] overflow-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-24">Basis</TableHead>
              <TableHead>Classification</TableHead>
              <TableHead>Clause / Category</TableHead>
              <TableHead>Penalty Description</TableHead>
              <TableHead className="text-right">Rate (%)</TableHead>
              <TableHead className="text-right">Calculated $/hr</TableHead>
              {canMutate && inspectData.award.instrumentType === "eba" && (
                <TableHead className="w-12" />
              )}
            </TableRow>
          </TableHeader>
          <TableBody>
            {filteredPenalties.length === 0 ? (
              <TableRow>
                <TableCell colSpan={7} className="text-center py-6 text-xs text-muted-foreground">
                  No penalty rows match the selected filters.
                </TableCell>
              </TableRow>
            ) : (
              filteredPenalties.slice(0, 250).map((p) => (
                <TableRow key={p.id}>
                  <TableCell>
                    {p.employmentBasis === "casual" ? (
                      <Badge variant="secondary" className="text-[10px] whitespace-nowrap">
                        Casual
                      </Badge>
                    ) : p.employmentBasis === "full_part_time" ? (
                      <Badge variant="outline" className="text-[10px] whitespace-nowrap">
                        FT / PT
                      </Badge>
                    ) : (
                      <Badge variant="outline" className="text-[10px] whitespace-nowrap">
                        All
                      </Badge>
                    )}
                  </TableCell>
                  <TableCell className="text-xs whitespace-nowrap">
                    {(p.basePayRateId && classificationNameByBaseRateId.get(p.basePayRateId)) ||
                      (p.classificationLevel ? `Level ${p.classificationLevel}` : "—")}
                  </TableCell>
                  <TableCell className="text-xs">{p.clauseDescription ?? "—"}</TableCell>
                  <TableCell className="text-xs font-medium">{p.penaltyDescription ?? "—"}</TableCell>
                  <TableCell className="text-right font-mono text-xs">
                    {p.rate ? `${Number(p.rate)}%` : "—"}
                  </TableCell>
                  <TableCell className="text-right font-mono text-xs">
                    {formatMoney(p.penaltyCalculatedValue)}
                  </TableCell>
                  {canMutate && inspectData.award.instrumentType === "eba" && (
                    <TableCell className="text-right">
                      <Button
                        size="icon"
                        variant="ghost"
                        className="h-7 w-7"
                        onClick={() => deleteEbaPenMutation.mutate(p.id)}
                      >
                        <Trash2 className="h-3.5 w-3.5 text-red-600" />
                      </Button>
                    </TableCell>
                  )}
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
        {filteredPenalties.length > 250 && (
          <div className="p-2 text-center text-xs text-muted-foreground border-t">
            Showing first 250 of {filteredPenalties.length} matching penalty rows. Filter by classification or clause to narrow further.
          </div>
        )}
      </div>
    </TabsContent>
  );
}
