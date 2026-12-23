import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Sparkles } from "lucide-react";
import { BillingTermsDialog } from "@/features/contracts/components/billing-terms-dialog";
import { ContractPreviewModal } from "@/features/contracts/components/contract-preview-modal";
import { ContractDocumentModal } from "@/features/contracts/components/contract-document-modal";
import { type AiContractChatModalProps } from "@/features/contracts/lib/aiContractChat";
import { useAiContractChat } from "@/features/contracts/hooks/useAiContractChat";
import { ChatMessages } from "@/features/contracts/components/ai-contract-chat/ChatMessages";
import { ChatComposer } from "@/features/contracts/components/ai-contract-chat/ChatComposer";
import { DraftPreviewPane } from "@/features/contracts/components/ai-contract-chat/DraftPreviewPane";

export function AiContractChatModal({ open, onOpenChange }: AiContractChatModalProps) {
  const chat = useAiContractChat({ open, onOpenChange });
  const {
    user, isAdmin, draft, resolvedRefs, setBillingTermsAcceptance, billingTermsDialogOpen,
    setBillingTermsDialogOpen, previewOpen, setPreviewOpen, previewSections,
    previewHeaderSubtitle, documentOpen, setDocumentOpen, documentContent, documentSummary,
    createContractMutation, generateContractMutation, canCreate,
  } = chat;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="max-w-6xl h-[90vh] flex flex-col p-0 gap-0 overflow-hidden"
        onPointerDownOutside={(e) => e.preventDefault()}
        onInteractOutside={(e) => e.preventDefault()}
        onEscapeKeyDown={(e) => e.preventDefault()}
        data-testid="dialog-ai-contract-chat"
      >
        <DialogHeader className="p-4 border-b border-border bg-gradient-to-r from-primary-50 to-accent-50 dark:from-primary/10 dark:to-accent/10">
          <DialogTitle className="flex items-center gap-2">
            <div className="h-8 w-8 rounded-lg bg-primary/10 flex items-center justify-center">
              <Sparkles className="h-4 w-4 text-primary" />
            </div>
            Draft a contract with AI
          </DialogTitle>
          <DialogDescription className="sr-only">
            Draft a contract by describing the hire in natural language.
          </DialogDescription>
        </DialogHeader>

        <div className="flex-1 grid grid-cols-1 md:grid-cols-5 min-h-0 bg-card">
          {/* Chat pane */}
          <div className="md:col-span-3 flex flex-col min-h-0 border-r border-border">
            <ChatMessages chat={chat} />

            {/* Composer */}
            <ChatComposer chat={chat} />
          </div>

          {/* Draft preview pane */}
          <DraftPreviewPane chat={chat} onOpenChange={onOpenChange} />
        </div>
      </DialogContent>
      <BillingTermsDialog
        open={billingTermsDialogOpen}
        onOpenChange={setBillingTermsDialogOpen}
        mode={isAdmin ? "sdp_offline" : "in_app"}
        businessId={isAdmin ? (draft.selectedBusinessId || undefined) : undefined}
        countryId={draft.countryId || undefined}
        businessName={isAdmin ? resolvedRefs.selectedBusinessId : (user as any)?.business?.name}
        onAccepted={(payload) => {
          setBillingTermsAcceptance(payload);
          createContractMutation.mutate({ billingTermsAcceptance: payload });
        }}
        allowSkip
        onSkip={() => createContractMutation.mutate({})}
      />
      <ContractPreviewModal
        open={previewOpen}
        onOpenChange={setPreviewOpen}
        headerSubtitle={previewHeaderSubtitle}
        sections={previewSections}
        onGenerate={() => generateContractMutation.mutate()}
        onGenerateDisabled={!canCreate}
        generatePending={generateContractMutation.isPending}
      />
      <ContractDocumentModal
        open={documentOpen}
        onOpenChange={setDocumentOpen}
        content={documentContent}
        summary={documentSummary}
      />
    </Dialog>
  );
}
