/**
 * SDP "Employing Entities": the queue of businesses asking to engage workers
 * through themselves, and every employing entity in one list (SDP's entity per
 * country plus approved or revoked business-owned entities, with owner and status).
 *
 * Any SDP role reads; super admin / admin review (inside the dialog, through
 * <EmployingEntityRequest businessId=…>, which carries the review actions).
 * Endpoint: GET /api/admin/employing-entities.
 */

import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Search } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { PageLoader } from "@/components/ui/loader";
import { useAuth } from "@/hooks/useAuth";
import { usePageHeader } from "@/contexts/AuthenticatedLayoutContext";
import { apiRequest } from "@/lib/queryClient";
import { EmployingEntityRequest, EntityStatusBadge, type EntityView } from "@/features/businesses/components/employing-entity-request";
import { BUSINESS_ENTITY_STATUS_LABEL, BUSINESS_ENTITY_STATUSES, type BusinessEntityStatus } from "@shared/employerEntity";

type EntityListRow = {
  kind: "sdp" | "business_entity";
  id: string;
  legalName: string;
  countryId: string;
  countryName: string | null;
  registrationNumber: string | null;
  ownerBusinessId: string | null;
  ownerName: string | null;
  status: BusinessEntityStatus;
  contractCount: number | null;
};

type Overview = { requests: EntityView[]; entities: EntityListRow[]; canReview: boolean };

const QUEUE = "pending,more_info_requested";

export default function EmployingEntitiesPage() {
  const { user } = useAuth();
  const isSdp = (user as any)?.userType === "sdp_internal" && !!(user as any)?.sdpRole;
  usePageHeader("Employing Entities", "Businesses asking to employ workers themselves, and every employing entity");

  const [status, setStatus] = useState<string>(QUEUE);
  const [search, setSearch] = useState("");
  const [opened, setOpened] = useState<{ businessId: string; entityId: string } | null>(null);
  const openBusinessId = opened?.businessId ?? null;

  const { data, isLoading, error } = useQuery<Overview>({
    queryKey: ["/api/admin/employing-entities", status, search],
    queryFn: async () => {
      const qs = new URLSearchParams();
      if (status !== "all") qs.set("status", status);
      if (search.trim()) qs.set("search", search.trim());
      return (await apiRequest("GET", `/api/admin/employing-entities?${qs.toString()}`)).json();
    },
    enabled: isSdp,
  });

  const openTitle = useMemo(
    () => data?.requests.find((r) => r.businessId === openBusinessId)?.businessName
      ?? data?.entities.find((e) => e.ownerBusinessId === openBusinessId)?.ownerName
      ?? "Business request",
    [data, openBusinessId],
  );

  if (!isSdp) {
    return <div className="p-6"><p className="text-sm text-muted-foreground">Access denied.</p></div>;
  }

  const waiting = data?.requests.filter((r) => r.status === "pending").length ?? 0;

  return (
    <div className="min-h-full bg-muted/30">
      <div className="mx-auto max-w-6xl space-y-4 p-6">
        <div className="relative max-w-sm">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input className="pl-9" placeholder="Search business or legal name" value={search} onChange={(e) => setSearch(e.target.value)} data-testid="input-entities-search" />
        </div>

        <Tabs defaultValue="requests">
          <TabsList>
            <TabsTrigger value="requests" data-testid="tab-entity-requests">
              Requests{waiting > 0 ? ` (${waiting})` : ""}
            </TabsTrigger>
            <TabsTrigger value="entities" data-testid="tab-entity-all">All entities</TabsTrigger>
          </TabsList>

          <TabsContent value="requests" className="space-y-3">
            <div className="w-64">
              <Select value={status} onValueChange={setStatus}>
                <SelectTrigger data-testid="select-entity-status"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value={QUEUE}>Waiting (review or more info)</SelectItem>
                  {BUSINESS_ENTITY_STATUSES.map((s) => <SelectItem key={s} value={s}>{BUSINESS_ENTITY_STATUS_LABEL[s]}</SelectItem>)}
                  <SelectItem value="all">All requests</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <Card>
              <CardContent className="p-0">
                {isLoading ? <PageLoader label="Loading requests" /> : error ? (
                  <p className="p-4 text-sm text-red-600">Could not load the requests.</p>
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Business</TableHead>
                        <TableHead>Country</TableHead>
                        <TableHead>Registration</TableHead>
                        <TableHead>Submitted</TableHead>
                        <TableHead>Status</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {(data?.requests ?? []).length === 0 ? (
                        <TableRow><TableCell colSpan={5} className="py-8 text-center text-muted-foreground">No requests.</TableCell></TableRow>
                      ) : data!.requests.map((r) => (
                        <TableRow key={r.id} className="cursor-pointer hover:bg-muted/40" onClick={() => setOpened({ businessId: r.businessId, entityId: r.id })} data-testid={`row-entity-request-${r.id}`}>
                          <TableCell>
                            <div className="font-medium">{r.businessName}</div>
                            {r.legalName !== r.businessName && <div className="text-xs text-muted-foreground">{r.legalName}</div>}
                          </TableCell>
                          <TableCell>{r.countryName}</TableCell>
                          <TableCell>{r.registrationNumber || "—"}</TableCell>
                          <TableCell>{r.submittedAt ? new Date(r.submittedAt).toLocaleDateString() : "—"}</TableCell>
                          <TableCell><EntityStatusBadge status={r.status} /></TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="entities">
            <Card>
              <CardContent className="p-0">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Legal name</TableHead>
                      <TableHead>Type</TableHead>
                      <TableHead>Owner</TableHead>
                      <TableHead>Country</TableHead>
                      <TableHead>Registration</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead className="text-right">Contracts</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {(data?.entities ?? []).map((e) => (
                      <TableRow
                        key={`${e.kind}-${e.id}`}
                        className={e.kind === "business_entity" ? "cursor-pointer hover:bg-muted/40" : undefined}
                        onClick={() => e.kind === "business_entity" && e.ownerBusinessId && setOpened({ businessId: e.ownerBusinessId, entityId: e.id })}
                        data-testid={`row-entity-${e.kind}-${e.id}`}
                      >
                        <TableCell className="font-medium">{e.legalName}</TableCell>
                        <TableCell>
                          <Badge variant="outline" className={e.kind === "sdp" ? "" : "border-emerald-200 bg-emerald-50 text-emerald-800"}>
                            {e.kind === "sdp" ? "SDP" : "Business-owned"}
                          </Badge>
                        </TableCell>
                        <TableCell>{e.ownerName}</TableCell>
                        <TableCell>{e.countryName}</TableCell>
                        <TableCell>{e.registrationNumber || "—"}</TableCell>
                        <TableCell>
                          {e.kind === "sdp"
                            ? <Badge variant="outline" className="border-emerald-200 bg-emerald-50 text-emerald-800">Active</Badge>
                            : <EntityStatusBadge status={e.status} />}
                        </TableCell>
                        <TableCell className="text-right">{e.contractCount ?? "—"}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </div>

      <Dialog open={!!openBusinessId} onOpenChange={(o) => { if (!o) setOpened(null); }}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>{openTitle}</DialogTitle>
          </DialogHeader>
          {opened && <EmployingEntityRequest key={`${opened.businessId}:${opened.entityId}`} businessId={opened.businessId} focusEntityId={opened.entityId} />}
        </DialogContent>
      </Dialog>
    </div>
  );
}
