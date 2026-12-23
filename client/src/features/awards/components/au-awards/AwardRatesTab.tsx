import { Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableHeader, TableRow, TableHead, TableBody, TableCell } from "@/components/ui/table";
import { TabsContent } from "@/components/ui/tabs";
import { formatMoney } from "@/features/awards/lib/auAwardsPage";
import type { AuAwardsPageState } from "@/features/awards/hooks/useAuAwardsPage";

export function AwardRatesTab({
  page,
  inspectData,
}: {
  page: AuAwardsPageState;
  inspectData: NonNullable<AuAwardsPageState["inspectData"]>;
}) {
  const { canMutate, ebaClsForm, setEbaClsForm, addEbaClsMutation, deleteEbaClsMutation } = page;

  return (
    <TabsContent value="rates" className="mt-3 space-y-3">
      {canMutate && inspectData.award.instrumentType === "eba" && (
        <div className="p-3 rounded-md border bg-muted/30 space-y-2">
          <div className="text-xs font-semibold">Add EBA Classification / Pay Rate</div>
          <div className="grid grid-cols-1 sm:grid-cols-5 gap-2">
            <Input
              placeholder="Classification (e.g. Level 2)"
              value={ebaClsForm.classification}
              onChange={(e) => setEbaClsForm((f) => ({ ...f, classification: e.target.value }))}
              className="h-8 text-xs sm:col-span-2"
            />
            <Input
              type="number"
              step="0.01"
              placeholder="Base rate ($)"
              value={ebaClsForm.baseRate}
              onChange={(e) => setEbaClsForm((f) => ({ ...f, baseRate: e.target.value }))}
              className="h-8 text-xs"
            />
            <Input
              type="number"
              step="0.01"
              placeholder="Hourly rate ($)"
              value={ebaClsForm.calculatedRate}
              onChange={(e) => setEbaClsForm((f) => ({ ...f, calculatedRate: e.target.value }))}
              className="h-8 text-xs"
            />
            <Button
              size="sm"
              className="h-8"
              disabled={
                addEbaClsMutation.isPending ||
                !ebaClsForm.classification.trim() ||
                !ebaClsForm.baseRate
              }
              onClick={() => addEbaClsMutation.mutate()}
            >
              <Plus className="h-3.5 w-3.5 mr-1" />
              Add Rate
            </Button>
          </div>
        </div>
      )}
      <div className="rounded-md border max-h-[50vh] overflow-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Classification</TableHead>
              <TableHead>Base Rate</TableHead>
              <TableHead>Hourly Rate</TableHead>
              <TableHead>Operative From</TableHead>
              {canMutate && inspectData.award.instrumentType === "eba" && (
                <TableHead className="w-12" />
              )}
            </TableRow>
          </TableHeader>
          <TableBody>
            {inspectData.classifications.length === 0 ? (
              <TableRow>
                <TableCell colSpan={5} className="text-center py-6 text-xs text-muted-foreground">
                  No classifications recorded yet.
                </TableCell>
              </TableRow>
            ) : (
              inspectData.classifications.map((c) => (
                <TableRow key={c.id}>
                  <TableCell>
                    <div className="font-medium text-sm">{c.classification}</div>
                    {c.parentClassificationName && (
                      <div className="text-xs text-muted-foreground">
                        {c.parentClassificationName}
                      </div>
                    )}
                  </TableCell>
                  <TableCell className="text-sm">
                    {formatMoney(c.baseRate)}{" "}
                    <span className="text-xs text-muted-foreground">{c.baseRateType}</span>
                  </TableCell>
                  <TableCell className="text-sm font-medium">
                    {formatMoney(c.calculatedRate)}{" "}
                    <span className="text-xs text-muted-foreground">
                      {c.calculatedRateType}
                    </span>
                  </TableCell>
                  <TableCell className="font-mono text-xs">{c.operativeFrom ?? "—"}</TableCell>
                  {canMutate && inspectData.award.instrumentType === "eba" && (
                    <TableCell className="text-right">
                      <Button
                        size="icon"
                        variant="ghost"
                        className="h-7 w-7"
                        onClick={() => deleteEbaClsMutation.mutate(c.id)}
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
      </div>
    </TabsContent>
  );
}
