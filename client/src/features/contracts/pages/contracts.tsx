import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { FileText, RotateCcw } from "lucide-react";
import { PageLoader } from "@/components/ui/loader";
import { ContractWizardModal } from "@/features/contracts/components/contract-wizard-modal";
import { AiContractChatModal } from "@/features/contracts/components/ai-contract-chat-modal";
import { BusinessProfileRequiredDialog } from "@/features/businesses/components/business-profile-required-dialog";
import { getSigningVocabulary } from "@shared/contractHelpers";
import { DataPagination } from "@/components/ui/data-pagination";
import { ContractActionsMenu } from "@/features/contracts/components/contract-actions-menu";
import { HostClientConfirmationDialog } from "@/features/contracts/components/host-client-confirmation-dialog";
import { RecordAcknowledgmentDialog } from "@/features/contracts/components/record-acknowledgment-dialog";
import { ContractRenewalDialog } from "@/features/contracts/components/contract-renewal-dialog";
import { ContractExtendDialog } from "@/features/contracts/components/contract-extend-dialog";
import { DeleteContractDialog } from "@/features/contracts/components/delete-contract-dialog";
import { canUseContractActions } from "@shared/contractLifecycle";
import { CONTRACT_QUICK_ACTIONS_ENABLED } from "@/features/contracts/lib/contractsPage";
import { useContractsPage } from "@/features/contracts/hooks/useContractsPage";
import { ContractsToolbar } from "@/features/contracts/components/contracts-page/ContractsToolbar";
import { ContractsGrid } from "@/features/contracts/components/contracts-page/ContractsGrid";
import { ContractsTable } from "@/features/contracts/components/contracts-page/ContractsTable";
import { ContractDetailsDialog } from "@/features/contracts/components/contract-details/ContractDetailsDialog";
import { ContractDocumentDialog } from "@/features/contracts/components/contract-details/ContractDocumentDialog";
import { LoadError } from "@/components/shared/LoadError";
import { isLoadFailure } from "@/lib/apiError";

export default function ContractsPage() {
  const page = useContractsPage();
  const {
    showContractWizard, setShowContractWizard, showAiContractChat, setShowAiContractChat,
    showProfileRequired, setShowProfileRequired, setSelectedContract, actionContract,
    activeAction, pendingOpenContractId, setPendingOpenContractId, deleteTarget, setDeleteTarget,
    acknowledgeTarget, setAcknowledgeTarget, setShowContractDetails, isEditingContract,
    setIsEditingContract, setFilterBusiness, setFilterStatus, preselectedWorkerId,
    setPreselectedWorkerId, viewMode, setSortBy, contractsPage, setContractsPage,
    CONTRACTS_PAGE_SIZE, user, isAuthenticated, isLoading, contractListData, isLoadingContracts, contractsError, refetchContracts,
    selectedContract, totalContracts, totalContractPages, openQuickAction, closeQuickAction,
    workers, countries, showRecallDialog, setShowRecallDialog, contractToRecall,
    setContractToRecall, showRenegotiateDialog, setShowRenegotiateDialog, contractToRenegotiate,
    setContractToRenegotiate, recallContractMutation, renegotiateContractMutation,
  } = page;


  // "View Details" (card) / "View" (list) with the quick-actions menu attached
  // as a split button: one joined control, main action on the left, menu on
  // the right. Plain function, not a component (see root CLAUDE.md).
  const renderViewWithActions = (contract: any, opts: { fullWidth: boolean; label: string; testId: string }) => {
    const withActions = CONTRACT_QUICK_ACTIONS_ENABLED && canUseContractActions(user as any, contract);
    return (
      <div className={opts.fullWidth ? 'flex w-full' : 'inline-flex'}>
        <Button
          variant="outline"
          size="sm"
          className={[opts.fullWidth ? 'flex-1' : '', withActions ? 'rounded-r-none border-r-0' : ''].filter(Boolean).join(' ')}
          onClick={() => {
            setSelectedContract(contract);
            setShowContractDetails(true);
          }}
          data-testid={opts.testId}
        >
          <FileText className={opts.fullWidth ? 'mr-2 h-4 w-4' : 'mr-1 h-3 w-3'} />
          {opts.label}
        </Button>
        {withActions && (
          <ContractActionsMenu
            contract={contract}
            className="rounded-l-none px-2.5"
            onConfirmClient={(c) => openQuickAction(c, 'confirm')}
            onRenew={(c) => openQuickAction(c, 'renew')}
            onExtend={(c) => openQuickAction(c, 'extend')}
            onRecordAcknowledgment={(c) => setAcknowledgeTarget(c)}
            onDelete={(c) => setDeleteTarget(c)}
          />
        )}
      </div>
    );
  };

  // Render login redirect without early return
  if (!isLoading && !isAuthenticated) {
    return (
      <div className="flex h-screen bg-gray-50">
        <div className="flex-1 flex items-center justify-center">
          <div className="text-center">
            <h1 className="text-2xl font-semibold mb-4">Authentication Required</h1>
            <p className="text-muted-foreground mb-4">Please log in to access contracts.</p>
            <button 
              onClick={() => window.location.href = '/login'}
              className="px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700"
            >
              Go to Login
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Show the full-page loader only for the very first load. Subsequent
  // refetches (filter/search/sort/page changes) are handled by
  // placeholderData: keepPreviousData so the page renders in place and the
  // search input keeps focus.
  if (isLoading || (isLoadingContracts && !contractListData)) {
    return <PageLoader label="Loading contracts" />;
  }

  return (
    <div className="p-6 space-y-6">
          {/* Filters and Actions */}
          <ContractsToolbar page={page} />

          {/* Contracts Display - Card or List View */}
          {isLoadFailure(contractsError) && !contractListData ? (
            <LoadError error={contractsError} fallback="Could not load contracts." onRetry={() => refetchContracts()} />
          ) : viewMode === 'card' ? (
            <ContractsGrid page={page} renderViewWithActions={renderViewWithActions} />
          ) : (
            /* List View */
            <ContractsTable page={page} renderViewWithActions={renderViewWithActions} />
          )}

          <DataPagination
            page={contractsPage}
            totalPages={totalContractPages}
            totalItems={totalContracts}
            pageSize={CONTRACTS_PAGE_SIZE}
            onPageChange={setContractsPage}
            label="contracts"
          />

          {/* Contract Wizard Modal - Same as Dashboard */}
          <ContractWizardModal
        open={showContractWizard}
        onOpenChange={(open) => {
          setShowContractWizard(open);
          if (!open) {
            setIsEditingContract(false);
            setSelectedContract(null);
            setPreselectedWorkerId(undefined);
          }
        }}
        workers={workers}
        countries={countries}
        editMode={isEditingContract}
        existingContract={isEditingContract ? selectedContract : null}
        preselectedWorkerId={preselectedWorkerId}
      />

      {/* AI Contract Chat Modal */}
      <AiContractChatModal
        open={showAiContractChat}
        onOpenChange={setShowAiContractChat}
      />

      <BusinessProfileRequiredDialog open={showProfileRequired} onOpenChange={setShowProfileRequired} />

      {/* Contract quick actions (triple-dot menu beside View Details) */}
      <HostClientConfirmationDialog open={activeAction === 'confirm'} onOpenChange={closeQuickAction} contract={actionContract} />
      <ContractRenewalDialog
        open={activeAction === 'renew'}
        onOpenChange={closeQuickAction}
        contract={actionContract}
        onCreated={(created) => {
          // The new contract is the newest row: show page 1 sorted by date and
          // open its details once the refreshed list has it.
          setFilterStatus('all');
          setFilterBusiness('all');
          setSortBy('date');
          setContractsPage(1);
          setShowContractDetails(false);
          setPendingOpenContractId(created?.id ?? null);
        }}
      />
      <ContractExtendDialog open={activeAction === 'extend'} onOpenChange={closeQuickAction} contract={actionContract} />
      <RecordAcknowledgmentDialog
        open={!!acknowledgeTarget}
        onOpenChange={(open) => { if (!open) setAcknowledgeTarget(null); }}
        contract={acknowledgeTarget}
      />
      <DeleteContractDialog
        open={!!deleteTarget}
        onOpenChange={(open) => { if (!open) setDeleteTarget(null); }}
        contract={deleteTarget}
        onDeleted={(id) => {
          // Close the details modal and drop the snapshot, or the derived
          // selectedContract would fall back to the deleted row after the refetch.
          setShowContractDetails(false);
          setSelectedContract(null);
          if (pendingOpenContractId === id) setPendingOpenContractId(null);
        }}
      />

      {/* Contract Details Modal - Comprehensive Summary */}
      <ContractDetailsDialog page={page} />

      {/* Contract Document Viewer Modal */}
      <ContractDocumentDialog page={page} />

      {/* Recall Confirmation Dialog */}
      <Dialog open={showRecallDialog} onOpenChange={setShowRecallDialog}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <RotateCcw className="h-5 w-5 text-amber-600" />
              Recall Contract
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <p className="text-sm text-secondary-600">
              Recalling this contract will cancel the {getSigningVocabulary(contractToRecall?.signingMode).nounAction} request. The worker will need to {getSigningVocabulary(contractToRecall?.signingMode).verbPresent} again after edits are made.
            </p>
            <p className="text-sm font-medium text-secondary-800">
              Contract: {contractToRecall?.contractName || contractToRecall?.customRoleTitle || contractToRecall?.roleTitle?.title || 'Contract'} — {contractToRecall?.worker?.firstName} {contractToRecall?.worker?.lastName}
            </p>
            <div className="flex justify-end gap-3">
              <Button variant="outline" onClick={() => { setShowRecallDialog(false); setContractToRecall(null); }}>
                Cancel
              </Button>
              <Button
                className="bg-amber-600 hover:bg-amber-700 text-white"
                disabled={recallContractMutation.isPending}
                onClick={() => contractToRecall && recallContractMutation.mutate(contractToRecall.id)}
                data-testid="button-confirm-recall"
              >
                {recallContractMutation.isPending ? 'Recalling...' : 'Yes, Recall Contract'}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Renegotiate Confirmation Dialog */}
      <Dialog open={showRenegotiateDialog} onOpenChange={setShowRenegotiateDialog}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <RotateCcw className="h-5 w-5 text-orange-600" />
              Renegotiate Contract
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <p className="text-sm text-secondary-600">
              This will unlock the {getSigningVocabulary(contractToRenegotiate?.signingMode).verbPast} contract for editing. The previous record is preserved as audit history, but the worker will need to {getSigningVocabulary(contractToRenegotiate?.signingMode).verbPresent} the revised contract once you re-send it.
            </p>
            <p className="text-sm font-medium text-secondary-800">
              Contract: {contractToRenegotiate?.contractName || contractToRenegotiate?.customRoleTitle || contractToRenegotiate?.roleTitle?.title || 'Contract'} — {contractToRenegotiate?.worker?.firstName} {contractToRenegotiate?.worker?.lastName}
            </p>
            <div className="flex justify-end gap-3">
              <Button variant="outline" onClick={() => { setShowRenegotiateDialog(false); setContractToRenegotiate(null); }}>
                Cancel
              </Button>
              <Button
                className="bg-orange-600 hover:bg-orange-700 text-white"
                disabled={renegotiateContractMutation.isPending}
                onClick={() => contractToRenegotiate && renegotiateContractMutation.mutate(contractToRenegotiate.id)}
                data-testid="button-confirm-renegotiate"
              >
                {renegotiateContractMutation.isPending ? 'Reopening...' : 'Yes, Reopen for Editing'}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}