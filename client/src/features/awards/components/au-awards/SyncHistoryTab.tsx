import { Badge } from "@/components/ui/badge";
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/card";
import { Table, TableHeader, TableRow, TableHead, TableBody, TableCell } from "@/components/ui/table";
import { TabsContent } from "@/components/ui/tabs";
import { formatDateTime } from "@/features/awards/lib/auAwardsPage";
import type { AuAwardsPageState } from "@/features/awards/hooks/useAuAwardsPage";

/** Tab: sync history. */
export function SyncHistoryTab({ page }: { page: AuAwardsPageState }) {
  const { summary } = page;

  return (
    <TabsContent value="logs">
      <Card>
        <CardHeader>
          <CardTitle>FWC Sync Audit History</CardTitle>
          <CardDescription>Recent catalog syncs, on-demand award syncs, and annual FY refreshes.</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="rounded-md border overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Started</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead>Award / FY</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Rows</TableHead>
                  <TableHead>Details</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {(summary?.recentLogs?.length ?? 0) === 0 ? (
                  <TableRow>
                    <TableCell colSpan={6} className="text-center py-8 text-muted-foreground">
                      No sync runs recorded yet.
                    </TableCell>
                  </TableRow>
                ) : (
                  summary!.recentLogs.map((log) => (
                    <TableRow key={log.id}>
                      <TableCell className="text-xs">{formatDateTime(log.startedAt)}</TableCell>
                      <TableCell className="capitalize text-sm">{log.syncType.replace("_", " ")}</TableCell>
                      <TableCell className="font-mono text-xs">
                        {log.awardCode || "Catalog"} {log.financialYear ? `(${log.financialYear})` : ""}
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant={log.status === "success" ? "default" : "destructive"}
                          className={log.status === "success" ? "bg-emerald-600" : ""}
                        >
                          {log.status}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right font-mono text-xs">
                        {log.recordsSynced.toLocaleString()}
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground max-w-md truncate">
                        {log.errorMessage || log.summary || "—"}
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>
    </TabsContent>
  );
}
