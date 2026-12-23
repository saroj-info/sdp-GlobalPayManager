import { Calendar, CheckCircle2, Plus, Search, Pencil, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "@/components/ui/select";
import { Table, TableHeader, TableRow, TableHead, TableBody, TableCell } from "@/components/ui/table";
import { TabsContent } from "@/components/ui/tabs";
import { AU_STATES, dayOfWeek } from "@/features/awards/lib/auAwardsPage";
import type { AuAwardsPageState } from "@/features/awards/hooks/useAuAwardsPage";

/** Tab: public holidays. */
export function HolidaysTab({ page }: { page: AuAwardsPageState }) {
  const {
    canMutate, seedHolidaysMutation, unverifiedVisibleIds, bulkVerifyHolidaysMutation,
    openAddHoliday, holidayState, setHolidayState, holidayFy, setHolidayFy, holidaySearch,
    setHolidaySearch, holidaysLoading, visibleHolidays, openEditHoliday, deleteHolidayMutation,
  } = page;

  return (
    <TabsContent value="holidays" className="space-y-4">
      <Card>
        <CardHeader>
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
            <div>
              <CardTitle>Australian Public Holidays (by State & Territory)</CardTitle>
              <CardDescription>
                Used by award interpretation and negotiated-rate checks. Seeded dates start unverified so an authorised reviewer can confirm local gazettes, regional days, and part-day holidays.
              </CardDescription>
            </div>
            {canMutate && (
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  variant="outline"
                  onClick={() => seedHolidaysMutation.mutate()}
                  disabled={seedHolidaysMutation.isPending}
                  data-testid="button-seed-holidays"
                >
                  <Calendar className="h-4 w-4 mr-2" />
                  Seed 2026–27 AU Holidays
                </Button>
                {unverifiedVisibleIds.length > 0 && (
                  <Button
                    variant="outline"
                    onClick={() =>
                      bulkVerifyHolidaysMutation.mutate({
                        ids: unverifiedVisibleIds,
                        verified: true,
                      })
                    }
                    disabled={bulkVerifyHolidaysMutation.isPending}
                  >
                    <CheckCircle2 className="h-4 w-4 mr-2 text-emerald-600" />
                    Verify Visible ({unverifiedVisibleIds.length})
                  </Button>
                )}
                <Button onClick={openAddHoliday} data-testid="button-add-holiday">
                  <Plus className="h-4 w-4 mr-2" />
                  Add Holiday
                </Button>
              </div>
            )}
          </div>
        </CardHeader>

        <CardContent className="space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <Select value={holidayState} onValueChange={setHolidayState}>
              <SelectTrigger className="w-40">
                <SelectValue placeholder="State" />
              </SelectTrigger>
              <SelectContent>
                {AU_STATES.map((st) => (
                  <SelectItem key={st} value={st}>
                    {st === "ALL" ? "All States / Territories" : st}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select value={holidayFy} onValueChange={setHolidayFy}>
              <SelectTrigger className="w-36">
                <SelectValue placeholder="Financial Year" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">All Years</SelectItem>
                <SelectItem value="2025-26">FY 2025-26</SelectItem>
                <SelectItem value="2026-27">FY 2026-27</SelectItem>
                <SelectItem value="2027-28">FY 2027-28</SelectItem>
              </SelectContent>
            </Select>

            <div className="relative flex-1 min-w-[200px] max-w-sm">
              <Search className="h-4 w-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <Input
                placeholder="Search holiday name or regional note..."
                value={holidaySearch}
                onChange={(e) => setHolidaySearch(e.target.value)}
                className="pl-9"
              />
            </div>
          </div>

          <div className="rounded-md border overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-32">Date</TableHead>
                  <TableHead className="w-16">Day</TableHead>
                  <TableHead className="w-24">State</TableHead>
                  <TableHead>Holiday Name</TableHead>
                  <TableHead>Flags</TableHead>
                  <TableHead>Status</TableHead>
                  {canMutate && <TableHead className="text-right w-28">Actions</TableHead>}
                </TableRow>
              </TableHeader>
              <TableBody>
                {holidaysLoading ? (
                  <TableRow>
                    <TableCell colSpan={7} className="text-center py-8 text-muted-foreground">
                      Loading public holidays...
                    </TableCell>
                  </TableRow>
                ) : visibleHolidays.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={7} className="text-center py-8 text-muted-foreground">
                      No public holidays stored for this filter. Click "Seed 2026–27 AU Holidays" or "Add Holiday".
                    </TableCell>
                  </TableRow>
                ) : (
                  visibleHolidays.map((h) => (
                    <TableRow key={h.id}>
                      <TableCell className="font-mono text-sm">{h.holidayDate}</TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {dayOfWeek(h.holidayDate)}
                      </TableCell>
                      <TableCell>
                        <Badge variant="secondary">{h.jurisdiction}</Badge>
                      </TableCell>
                      <TableCell>
                        <div className="font-medium">{h.name}</div>
                        {h.regionalNote && (
                          <div className="text-xs text-muted-foreground">{h.regionalNote}</div>
                        )}
                      </TableCell>
                      <TableCell>
                        <div className="flex flex-wrap gap-1">
                          {h.isPartDay && (
                            <Badge variant="outline" className="text-xs">
                              Part-day {h.partDayStart}–{h.partDayEnd}
                            </Badge>
                          )}
                          {h.isRegional && (
                            <Badge variant="outline" className="text-xs">
                              Regional
                            </Badge>
                          )}
                          {!h.isPartDay && !h.isRegional && (
                            <span className="text-xs text-muted-foreground">Full day</span>
                          )}
                        </div>
                      </TableCell>
                      <TableCell>
                        {h.isVerified ? (
                          <Badge className="bg-emerald-600 hover:bg-emerald-700 text-white">
                            Verified
                          </Badge>
                        ) : (
                          <Badge variant="outline" className="border-amber-500 text-amber-700">
                            Unverified
                          </Badge>
                        )}
                      </TableCell>
                      {canMutate && (
                        <TableCell className="text-right">
                          <div className="flex items-center justify-end gap-1">
                            <Button
                              size="icon"
                              variant="ghost"
                              onClick={() => openEditHoliday(h)}
                              title="Edit holiday"
                            >
                              <Pencil className="h-4 w-4" />
                            </Button>
                            <Button
                              size="icon"
                              variant="ghost"
                              onClick={() => deleteHolidayMutation.mutate(h.id)}
                              title="Delete holiday"
                            >
                              <Trash2 className="h-4 w-4 text-red-600" />
                            </Button>
                          </div>
                        </TableCell>
                      )}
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
