import { Lock, FileText, CheckCircle, Trash2, RotateCcw, Edit, Clock, Mail } from "lucide-react";
import { Button } from "@/components/ui/button";
import { getSigningVocabulary } from "@shared/contractHelpers";
import { canUseContractActions, canRecordAcknowledgment } from "@shared/contractLifecycle";
import type { ContractsPageState } from "@/features/contracts/hooks/useContractsPage";

/** Buttons under the contract summary: view, sign, send, edit, recall, delete. */
export function ContractActionsBar({
  page,
  selectedContract,
}: {
  page: ContractsPageState;
  selectedContract: NonNullable<ContractsPageState["selectedContract"]>;
}) {
  const {
    user, toast, setShowContractDocument, setDeleteTarget, setContractToRenegotiate,
    setShowRenegotiateDialog, setContractToRecall, setShowRecallDialog, setIsEditingContract,
    setShowContractDetails, setShowContractWizard, refreshDocumentMutation, setAcknowledgeTarget,
    sendForSigningMutation,
  } = page;

  return (
    <div className="flex flex-wrap justify-center gap-2 pt-4 border-t mt-2">
      {((user as any)?.userType === 'worker' || (selectedContract as any)?.readOnly === true) ? (
        // Worker / Host Client view - read-only
        <>
          {(selectedContract as any)?.viewerRole === 'host_client' && (
            <div className="flex items-center gap-2 px-3 py-2 bg-blue-50 text-blue-700 rounded-md">
              <Lock className="h-4 w-4" />
              <span className="text-sm font-medium">Host Client View (Read-only)</span>
            </div>
          )}
          {(selectedContract as any)?.signingMode !== 'acknowledgment' && (
          <Button
            variant="outline"
            size="sm"
            data-testid="button-view-document"
            onClick={() => {
              if (!selectedContract?.contractDocument) {
                toast({
                  title: "No Document",
                  description: "This contract document has not been generated yet.",
                  variant: "destructive"
                });
                return;
              }
              setShowContractDocument(true);
            }}
          >
            <FileText className="mr-2 h-4 w-4" />
            View Document
          </Button>
          )}
          {selectedContract?.signedAt && (
            <div className="flex items-center gap-2 px-3 py-1.5 bg-green-50 text-green-700 rounded-md text-sm">
              <CheckCircle className="h-4 w-4" />
              <span className="font-medium">{getSigningVocabulary((selectedContract as any).signingMode).doneLabel}</span>
            </div>
          )}
        </>
      ) : (
        // Business/SDP Internal view - full functionality with locking
        (() => {
          const sigStatus = selectedContract?.derivedSignatureStatus || selectedContract?.signatureStatus || '';
          const isLocked = ['sent_for_signature', 'partially_signed'].includes(sigStatus);
          const isFullySigned = sigStatus === 'fully_signed' || !!selectedContract?.signedAt;
          // Signed outside the platform: no document, acknowledgment wording.
          const vocab = getSigningVocabulary((selectedContract as any)?.signingMode);
          const isAck = vocab.isAcknowledgment;
          return (
            <>
              {/* Delete sits apart at the left edge (mr-auto); the other actions form
                  one right-aligned group that wraps as a block, never one stray button.
                  Every signing state; the server refuses once timesheets / invoices exist. */}
              {canUseContractActions(user as any, selectedContract) && (
                <Button
                  variant="outline"
                  size="sm"
                  className="mr-auto border-destructive/40 text-destructive hover:bg-destructive/10 hover:text-destructive"
                  onClick={() => setDeleteTarget(selectedContract)}
                  title="Delete this contract"
                  data-testid="button-delete-contract"
                >
                  <Trash2 className="mr-2 h-4 w-4" />
                  Delete
                </Button>
              )}
              <div className="flex flex-wrap items-center justify-end gap-2">
              {/* Edit or Recall based on lock state */}
              {isFullySigned ? (
                <>
                  <div className="flex items-center gap-2 px-3 py-1.5 bg-green-50 text-green-700 rounded-md text-sm" data-testid="badge-signed-locked">
                    <Lock className="h-4 w-4" />
                    <span className="font-medium">{vocab.lockedLabel}</span>
                  </div>
                  {/* Renegotiation is an SDP-only action. Business users can request it but cannot trigger themselves. */}
                  {(user as any)?.userType === 'sdp_internal' && (
                    <Button
                      variant="outline"
                      size="sm"
                      className="border-orange-400 text-orange-700 hover:bg-orange-50"
                      data-testid="button-renegotiate-contract"
                      onClick={() => {
                        setContractToRenegotiate(selectedContract);
                        setShowRenegotiateDialog(true);
                      }}
                    >
                      <RotateCcw className="mr-2 h-4 w-4" />
                      Renegotiate
                    </Button>
                  )}
                </>
              ) : isLocked ? (
                <Button
                  variant="outline"
                  size="sm"
                  className="border-amber-400 text-amber-700 hover:bg-amber-50"
                  data-testid="button-recall-contract"
                  onClick={() => {
                    setContractToRecall(selectedContract);
                    setShowRecallDialog(true);
                  }}
                >
                  <RotateCcw className="mr-2 h-4 w-4" />
                  Recall
                </Button>
              ) : (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setIsEditingContract(true);
                    setShowContractDetails(false);
                    setShowContractWizard(true);
                  }}
                  data-testid="button-edit-contract"
                >
                  <Edit className="mr-2 h-4 w-4" />
                  Edit Contract
                </Button>
              )}
              {!isAck && (
              <Button
                variant="outline"
                size="sm"
                data-testid="button-view-document"
                onClick={() => {
                  if (!selectedContract?.contractDocument) {
                    toast({
                      title: "No Document",
                      description: "This contract document has not been generated yet.",
                      variant: "destructive"
                    });
                    return;
                  }
                  setShowContractDocument(true);
                }}
              >
                <FileText className="mr-2 h-4 w-4" />
                View Document
              </Button>
              )}
              {!isLocked && !isFullySigned && !isAck && (selectedContract as any).templateId && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => refreshDocumentMutation.mutate(selectedContract.id)}
                  disabled={refreshDocumentMutation.isPending}
                  data-testid="button-refresh-document"
                  title="Re-render the saved document with the latest remuneration lines, role title, etc."
                >
                  {refreshDocumentMutation.isPending ? (
                    <>
                      <Clock className="mr-2 h-4 w-4 animate-spin" />
                      Refreshing...
                    </>
                  ) : (
                    <>
                      <RotateCcw className="mr-2 h-4 w-4" />
                      Refresh Document
                    </>
                  )}
                </Button>
              )}
              {canRecordAcknowledgment(user as any, selectedContract as any) && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setAcknowledgeTarget(selectedContract)}
                  title="Record the acknowledgment on behalf of the worker"
                  data-testid="button-record-acknowledgment"
                >
                  <CheckCircle className="mr-2 h-4 w-4" />
                  Record Acknowledgment
                </Button>
              )}
              {!isLocked && !isFullySigned && (
                <Button
                  variant="default"
                  size="sm"
                  onClick={() => sendForSigningMutation.mutate(selectedContract)}
                  disabled={sendForSigningMutation.isPending}
                  data-testid="button-send-for-signing"
                >
                  {sendForSigningMutation.isPending ? (
                    <>
                      <Clock className="mr-2 h-4 w-4 animate-spin" />
                      Sending...
                    </>
                  ) : (
                    <>
                      <Mail className="mr-2 h-4 w-4" />
                      {vocab.sendAction}
                    </>
                  )}
                </Button>
              )}
              {isLocked && (
                <div className="flex items-center gap-2 px-3 py-1.5 bg-amber-50 text-amber-700 rounded-md text-sm">
                  <Clock className="h-4 w-4" />
                  {vocab.awaitingLabel}
                </div>
              )}
              {(isLocked || isFullySigned) && (
                <Button variant="outline" size="sm" onClick={() => setShowContractDetails(false)} data-testid="button-close-contract">
                  Close
                </Button>
              )}
              </div>
            </>
          );
        })()
      )}
    </div>
  );
}
