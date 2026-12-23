import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "@/components/ui/select";
import { AU_STATES } from "@/features/awards/lib/auAwardsPage";
import type { AuAwardsPageState } from "@/features/awards/hooks/useAuAwardsPage";

/** Add or edit a public holiday. */
export function HolidayDialog({ page }: { page: AuAwardsPageState }) {
  const {
    holidayModalOpen, setHolidayModalOpen, editingHoliday, holidayForm, setHolidayForm,
    saveHolidayMutation,
  } = page;

  return (
    <Dialog open={holidayModalOpen} onOpenChange={setHolidayModalOpen}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{editingHoliday ? "Edit Public Holiday" : "Add Public Holiday"}</DialogTitle>
          <DialogDescription>
            Store Australian state, territory, regional, or part-day public holidays for award interpretation.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>State / Territory</Label>
              <Select
                value={holidayForm.jurisdiction}
                onValueChange={(v) => setHolidayForm((f) => ({ ...f, jurisdiction: v }))}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {AU_STATES.filter((s) => s !== "ALL").map((st) => (
                    <SelectItem key={st} value={st}>
                      {st}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Date</Label>
              <Input
                type="date"
                value={holidayForm.holidayDate}
                onChange={(e) => setHolidayForm((f) => ({ ...f, holidayDate: e.target.value }))}
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label>Holiday Name</Label>
            <Input
              placeholder="e.g. Labour Day"
              value={holidayForm.name}
              onChange={(e) => setHolidayForm((f) => ({ ...f, name: e.target.value }))}
            />
          </div>

          <div className="flex items-center space-x-2">
            <Checkbox
              id="holiday-part-day"
              checked={holidayForm.isPartDay}
              onCheckedChange={(v) => setHolidayForm((f) => ({ ...f, isPartDay: Boolean(v) }))}
            />
            <Label htmlFor="holiday-part-day">Part-day public holiday (e.g. SA/QLD/NT Christmas Eve)</Label>
          </div>

          {holidayForm.isPartDay && (
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Start Time (24h)</Label>
                <Input
                  placeholder="19:00"
                  value={holidayForm.partDayStart}
                  onChange={(e) => setHolidayForm((f) => ({ ...f, partDayStart: e.target.value }))}
                />
              </div>
              <div className="space-y-1.5">
                <Label>End Time (24h)</Label>
                <Input
                  placeholder="24:00"
                  value={holidayForm.partDayEnd}
                  onChange={(e) => setHolidayForm((f) => ({ ...f, partDayEnd: e.target.value }))}
                />
              </div>
            </div>
          )}

          <div className="flex items-center space-x-2">
            <Checkbox
              id="holiday-regional"
              checked={holidayForm.isRegional}
              onCheckedChange={(v) => setHolidayForm((f) => ({ ...f, isRegional: Boolean(v) }))}
            />
            <Label htmlFor="holiday-regional">Regional / local holiday only</Label>
          </div>

          {holidayForm.isRegional && (
            <div className="space-y-1.5">
              <Label>Regional Note</Label>
              <Input
                placeholder="e.g. Brisbane area only"
                value={holidayForm.regionalNote}
                onChange={(e) => setHolidayForm((f) => ({ ...f, regionalNote: e.target.value }))}
              />
            </div>
          )}

          <div className="space-y-1.5">
            <Label>Source / Gazette Reference</Label>
            <Input
              placeholder="e.g. NSW Public Holidays Act 2010"
              value={holidayForm.source}
              onChange={(e) => setHolidayForm((f) => ({ ...f, source: e.target.value }))}
            />
          </div>

          <div className="flex items-center space-x-2">
            <Checkbox
              id="holiday-verified"
              checked={holidayForm.isVerified}
              onCheckedChange={(v) => setHolidayForm((f) => ({ ...f, isVerified: Boolean(v) }))}
            />
            <Label htmlFor="holiday-verified">Verified against official state/territory gazette</Label>
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => setHolidayModalOpen(false)}>
            Cancel
          </Button>
          <Button
            onClick={() => saveHolidayMutation.mutate()}
            disabled={saveHolidayMutation.isPending || !holidayForm.name.trim()}
          >
            {editingHoliday ? "Save Changes" : "Add Holiday"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
