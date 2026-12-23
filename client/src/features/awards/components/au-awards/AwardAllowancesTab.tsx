import { Plus, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "@/components/ui/select";
import { Table, TableHeader, TableRow, TableHead, TableBody, TableCell } from "@/components/ui/table";
import { TabsContent } from "@/components/ui/tabs";
import { formatMoney } from "@/features/awards/lib/auAwardsPage";
import type { AuAwardsPageState } from "@/features/awards/hooks/useAuAwardsPage";

export function AwardAllowancesTab({
  page,
  inspectData,
}: {
  page: AuAwardsPageState;
  inspectData: NonNullable<AuAwardsPageState["inspectData"]>;
}) {
  const { canMutate, ebaAlwForm, setEbaAlwForm, addEbaAlwMutation, deleteEbaAlwMutation } = page;

  return (
    <TabsContent value="allowances" className="mt-3 space-y-3">
      {canMutate && inspectData.award.instrumentType === "eba" && (
        <div className="p-3 rounded-md border bg-muted/30 space-y-2">
          <div className="text-xs font-semibold">Add EBA Allowance</div>
          <div className="grid grid-cols-1 sm:grid-cols-6 gap-2">
            <Select
              value={ebaAlwForm.allowanceType}
              onValueChange={(v) =>
                setEbaAlwForm((f) => ({ ...f, allowanceType: v as "wage" | "expense" }))
              }
            >
              <SelectTrigger className="h-8 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="wage">Wage</SelectItem>
                <SelectItem value="expense">Expense</SelectItem>
              </SelectContent>
            </Select>
            <Input
              placeholder="Allowance name"
              value={ebaAlwForm.allowance}
              onChange={(e) => setEbaAlwForm((f) => ({ ...f, allowance: e.target.value }))}
              className="h-8 text-xs sm:col-span-2"
            />
            <Input
              placeholder="Clause (e.g. 18.2)"
              value={ebaAlwForm.clauses}
              onChange={(e) => setEbaAlwForm((f) => ({ ...f, clauses: e.target.value }))}
              className="h-8 text-xs"
            />
            <Input
              type="number"
              step="0.01"
              placeholder="Amount ($)"
              value={ebaAlwForm.allowanceAmount}
              onChange={(e) => setEbaAlwForm((f) => ({ ...f, allowanceAmount: e.target.value }))}
              className="h-8 text-xs"
            />
            <Button
              size="sm"
              className="h-8"
              disabled={
                addEbaAlwMutation.isPending ||
                !ebaAlwForm.allowance.trim() ||
                !ebaAlwForm.allowanceAmount
              }
              onClick={() => addEbaAlwMutation.mutate()}
            >
              <Plus className="h-3.5 w-3.5 mr-1" />
              Add
            </Button>
          </div>
        </div>
      )}
      <div className="rounded-md border max-h-[50vh] overflow-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Type</TableHead>
              <TableHead>Allowance</TableHead>
              <TableHead>Clause</TableHead>
              <TableHead className="text-right">Amount</TableHead>
              <TableHead>Frequency</TableHead>
              {canMutate && inspectData.award.instrumentType === "eba" && (
                <TableHead className="w-12" />
              )}
            </TableRow>
          </TableHeader>
          <TableBody>
            {inspectData.allowances.length === 0 ? (
              <TableRow>
                <TableCell colSpan={6} className="text-center py-6 text-xs text-muted-foreground">
                  No allowances recorded yet.
                </TableCell>
              </TableRow>
            ) : (
              inspectData.allowances.map((a) => (
                <TableRow key={a.id}>
                  <TableCell>
                    <Badge variant="outline" className="capitalize">
                      {a.allowanceType}
                    </Badge>
                    {a.isAllPurpose && (
                      <Badge className="ml-1 bg-blue-600 text-white text-[10px]">
                        All-purpose
                      </Badge>
                    )}
                  </TableCell>
                  <TableCell className="text-sm">{a.allowance}</TableCell>
                  <TableCell className="font-mono text-xs">{a.clauses ?? "—"}</TableCell>
                  <TableCell className="text-right font-mono text-sm">
                    {formatMoney(a.allowanceAmount)}
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground">
                    {a.paymentFrequency ?? "—"}
                  </TableCell>
                  {canMutate && inspectData.award.instrumentType === "eba" && (
                    <TableCell className="text-right">
                      <Button
                        size="icon"
                        variant="ghost"
                        className="h-7 w-7"
                        onClick={() => deleteEbaAlwMutation.mutate(a.id)}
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
