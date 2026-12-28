/**
 * "Record Acknowledgment": SDP or the employing business records that the worker (or the
 * third-party contact) acknowledged a contract signed outside the platform, instead of waiting
 * for the emailed link. Saves through POST /api/contracts/:id/acknowledgment
 * (modules/contractLifecycle).
 */
import { useEffect, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { format } from "date-fns";
import { CheckCircle2, Info } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { recordAcknowledgmentSchema, type RecordAcknowledgmentInput } from "@shared/contractLifecycle";
import { extractApiErrorMessage } from "@/lib/apiError";

interface RecordAcknowledgmentDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  contract: any | null;
}

/** The user's own calendar day (the shared `todayDay` is UTC). */
const localToday = () => format(new Date(), "yyyy-MM-dd");

export function RecordAcknowledgmentDialog({ open, onOpenChange, contract }: RecordAcknowledgmentDialogProps) {
  const { toast } = useToast();
  const [acknowledgedBy, setAcknowledgedBy] = useState("");
  const [acknowledgedOn, setAcknowledgedOn] = useState("");
  const [note, setNote] = useState("");
  const [formError, setFormError] = useState<string | null>(null);

  const workerName = contract?.worker ? `${contract.worker.firstName ?? ""} ${contract.worker.lastName ?? ""}`.trim() : "";

  // Seed each time the dialog opens.
  useEffect(() => {
    if (!open || !contract) return;
    setAcknowledgedBy(workerName);
    setAcknowledgedOn(localToday());
    setNote("");
    setFormError(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, contract?.id]);

  const recordMutation = useMutation({
    mutationFn: async (input: RecordAcknowledgmentInput): Promise<{ emailSent: boolean }> => {
      const res = await apiRequest("POST", `/api/contracts/${contract.id}/acknowledgment`, input);
      return res.json();
    },
    onSuccess: async ({ emailSent }) => {
      await queryClient.invalidateQueries({
        predicate: (q) => typeof q.queryKey[0] === "string" && q.queryKey[0].startsWith("/api/contracts"),
      });
      onOpenChange(false);
      if (emailSent) {
        toast({ title: "Acknowledgment recorded", description: "The contract is now active. The worker was told by email." });
      } else {
        toast({
          title: "Acknowledgment recorded, email not sent",
          description: "The contract is now active, but the email to the worker could not be sent. Please let them know.",
          variant: "destructive",
        });
      }
    },
    onError: (err) => {
      setFormError(extractApiErrorMessage(err, "Could not record the acknowledgment. Please try again."));
    },
  });

  const submit = () => {
    setFormError(null);
    if (acknowledgedOn > localToday()) return setFormError("The date cannot be in the future.");
    const parsed = recordAcknowledgmentSchema.safeParse({ acknowledgedBy, acknowledgedOn, note });
    if (!parsed.success) return setFormError(parsed.error.issues[0]?.message ?? "Check the details.");
    recordMutation.mutate(parsed.data);
  };

  if (!contract) return null;
  const contractLabel = contract.contractName || contract.customRoleTitle || contract.roleTitle?.title || "this contract";

  return (
    <Dialog open={open} onOpenChange={(next) => !recordMutation.isPending && onOpenChange(next)}>
      <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto" data-testid="dialog-record-acknowledgment">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <CheckCircle2 className="h-5 w-5 text-primary" />
            Record Acknowledgment
          </DialogTitle>
          <DialogDescription>
            Record that <span className="font-medium text-foreground">{contractLabel}</span>
            {workerName ? ` for ${workerName}` : ""} was acknowledged outside the platform.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="flex gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
            <Info className="mt-0.5 h-4 w-4 shrink-0" />
            <p>
              The contract becomes active and locked, as if the worker had used the emailed link. Your name is kept with
              the record, and the worker is told by email.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label htmlFor="ack-by">Acknowledged by *</Label>
              <Input
                id="ack-by"
                value={acknowledgedBy}
                maxLength={200}
                placeholder="Worker or third-party contact"
                onChange={(e) => setAcknowledgedBy(e.target.value)}
                data-testid="input-acknowledged-by"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ack-on">Date acknowledged *</Label>
              <Input
                id="ack-on"
                type="date"
                value={acknowledgedOn}
                max={localToday()}
                onChange={(e) => setAcknowledgedOn(e.target.value)}
                data-testid="input-acknowledged-on"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="ack-note">How was this confirmed? *</Label>
            <Textarea
              id="ack-note"
              value={note}
              maxLength={1000}
              rows={3}
              placeholder="e.g. Signed copy received by email on 12 December"
              onChange={(e) => setNote(e.target.value)}
              data-testid="input-acknowledgment-note"
            />
            <p className="text-xs text-muted-foreground">Visible to SDP and the employing business only.</p>
          </div>

          {formError && <p className="text-sm text-red-600" role="alert" data-testid="text-acknowledgment-error">{formError}</p>}

          <div className="flex justify-end gap-3 pt-1">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={recordMutation.isPending}>
              Cancel
            </Button>
            <Button type="button" onClick={submit} disabled={recordMutation.isPending} data-testid="button-save-acknowledgment">
              {recordMutation.isPending ? "Recording…" : "Record acknowledgment"}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
