import { Button } from "@/components/ui/button";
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
import { FINANCIAL_YEARS } from "@/features/awards/lib/auAwardsPage";
import type { AuAwardsPageState } from "@/features/awards/hooks/useAuAwardsPage";

/** Create an enterprise agreement. */
export function EbaDialog({ page }: { page: AuAwardsPageState }) {
  const { ebaModalOpen, setEbaModalOpen, ebaForm, setEbaForm, createEbaMutation } = page;

  return (
    <Dialog open={ebaModalOpen} onOpenChange={setEbaModalOpen}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Add Enterprise Agreement (EBA)</DialogTitle>
          <DialogDescription>
            Register a custom Enterprise Agreement alongside Fair Work Modern Awards. After creating it, you can enter its classifications, penalty/overtime rates, and allowances.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Internal Code</Label>
              <Input
                placeholder="e.g. EBA-ACME-2026"
                value={ebaForm.code}
                onChange={(e) => setEbaForm((f) => ({ ...f, code: e.target.value.toUpperCase() }))}
                data-testid="input-eba-code"
              />
            </div>
            <div className="space-y-1.5">
              <Label>Financial Year</Label>
              <Select
                value={ebaForm.financialYear}
                onValueChange={(v) => setEbaForm((f) => ({ ...f, financialYear: v }))}
              >
                <SelectTrigger>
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
            </div>
          </div>

          <div className="space-y-1.5">
            <Label>Agreement Name</Label>
            <Input
              placeholder="e.g. Acme Resources Enterprise Agreement 2026"
              value={ebaForm.name}
              onChange={(e) => setEbaForm((f) => ({ ...f, name: e.target.value }))}
              data-testid="input-eba-name"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>FWC Agreement ID (optional)</Label>
              <Input
                placeholder="e.g. AE521400"
                value={ebaForm.ebaAgreementId}
                onChange={(e) => setEbaForm((f) => ({ ...f, ebaAgreementId: e.target.value }))}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Employer / Client (optional)</Label>
              <Input
                placeholder="e.g. Acme Resources Pty Ltd"
                value={ebaForm.ebaEmployerName}
                onChange={(e) => setEbaForm((f) => ({ ...f, ebaEmployerName: e.target.value }))}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Operative From</Label>
              <Input
                type="date"
                value={ebaForm.awardOperativeFrom}
                onChange={(e) => setEbaForm((f) => ({ ...f, awardOperativeFrom: e.target.value }))}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Nominal Expiry (optional)</Label>
              <Input
                type="date"
                value={ebaForm.awardOperativeTo}
                onChange={(e) => setEbaForm((f) => ({ ...f, awardOperativeTo: e.target.value }))}
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label>Notes (optional)</Label>
            <Input
              placeholder="Scope, sites covered, or clause references"
              value={ebaForm.ebaNotes}
              onChange={(e) => setEbaForm((f) => ({ ...f, ebaNotes: e.target.value }))}
            />
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => setEbaModalOpen(false)}>
            Cancel
          </Button>
          <Button
            onClick={() => createEbaMutation.mutate()}
            disabled={
              createEbaMutation.isPending || !ebaForm.code.trim() || !ebaForm.name.trim()
            }
            data-testid="button-save-eba"
          >
            Create EBA
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
