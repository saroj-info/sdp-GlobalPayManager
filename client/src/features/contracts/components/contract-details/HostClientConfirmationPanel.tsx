import { useState } from "react";
import { ClipboardCheck, ExternalLink, Edit } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { confirmationBadgeClass } from "@/features/contracts/lib/contractsPage";
import { useToast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/queryClient";
import {
  type HostClientConfirmationStatus,
  HOST_CLIENT_CONFIRMATION_LABELS,
} from "@shared/contractLifecycle";
import { extractApiErrorMessage } from "@/lib/apiError";

/** Host client confirmation panel in the contract summary (Customer Work only). */
export function HostClientConfirmationPanel({ contract, canUpdate, showNote, onUpdate }: {
  contract: any;
  canUpdate: boolean;
  showNote: boolean;
  onUpdate: () => void;
}) {
  const { toast } = useToast();
  const [docOpening, setDocOpening] = useState(false);
  const status = contract?.hostClientConfirmationStatus as HostClientConfirmationStatus | null | undefined;

  const openDocument = async () => {
    setDocOpening(true);
    try {
      const res = await apiRequest('GET', `/api/contracts/${contract.id}/host-client-confirmation/document-url`);
      const { url } = (await res.json()) as { url: string };
      window.open(url, '_blank', 'noopener');
    } catch (err) {
      toast({ title: "Couldn't open the file", description: extractApiErrorMessage(err, 'Please try again.'), variant: 'destructive' });
    } finally {
      setDocOpening(false);
    }
  };

  return (
    <div className="border rounded-lg overflow-hidden" data-testid="panel-host-client-confirmation">
      <div className="px-4 py-2 bg-secondary-50 border-b flex items-center justify-between gap-2">
        <p className="text-xs font-semibold uppercase tracking-wide text-secondary-700">Host Client Confirmation</p>
        {status ? (
          <Badge className={confirmationBadgeClass[status]} data-testid="badge-host-client-confirmation">{HOST_CLIENT_CONFIRMATION_LABELS[status]}</Badge>
        ) : (
          <Badge variant="outline" data-testid="badge-host-client-confirmation">Not recorded</Badge>
        )}
      </div>
      <div className="p-4 text-sm">
        {!status ? (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="text-muted-foreground">No confirmation from the host client has been recorded for this contract.</span>
            {canUpdate && (
              <Button type="button" size="sm" onClick={onUpdate} data-testid="button-host-client-confirmation-update">
                <ClipboardCheck className="h-4 w-4 mr-1" /> Record confirmation
              </Button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <p className="text-xs text-muted-foreground">Confirmed on</p>
              <p className="font-medium">{contract.hostClientConfirmedAt ? new Date(contract.hostClientConfirmedAt).toLocaleDateString() : '—'}</p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">PO / SOW reference</p>
              <p className="font-medium">{contract.hostClientReference || '—'}</p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Last updated</p>
              <p className="font-medium">{contract.hostClientConfirmationUpdatedAt ? new Date(contract.hostClientConfirmationUpdatedAt).toLocaleString() : '—'}</p>
            </div>
            {showNote && contract.hostClientConfirmationNote && (
              <div className="md:col-span-2">
                <p className="text-xs text-muted-foreground">Note</p>
                <p className="font-medium whitespace-pre-wrap">{contract.hostClientConfirmationNote}</p>
              </div>
            )}
            <div className="md:col-span-2 flex flex-wrap gap-2 pt-1">
              {contract.hostClientConfirmationDocumentPath && (
                <Button type="button" variant="outline" size="sm" onClick={openDocument} disabled={docOpening} data-testid="button-host-client-confirmation-document">
                  <ExternalLink className="h-4 w-4 mr-1" /> Confirmation file
                </Button>
              )}
              {canUpdate && (
                <Button type="button" variant="outline" size="sm" onClick={onUpdate} data-testid="button-host-client-confirmation-update">
                  <Edit className="h-4 w-4 mr-1" /> Update
                </Button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
