import { CheckCircle2, Eye, Loader2, FileText } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { AiContractChatState } from "@/features/contracts/hooks/useAiContractChat";
import { DraftPreviewHeader } from "./DraftPreviewHeader";
import { DraftPreviewSteps } from "./DraftPreviewSteps";

/** The draft so far, step by step, with the create button. */
export function DraftPreviewPane({ chat, onOpenChange }: { chat: AiContractChatState; onOpenChange: (open: boolean) => void }) {
  const {
    handlePreview, canPreview, generateContractMutation, canCreate, handleCreateClick,
    createContractMutation,
  } = chat;

  return (
    <div className="md:col-span-2 flex flex-col min-h-0 bg-muted/30">
      <DraftPreviewHeader chat={chat} />
      <DraftPreviewSteps chat={chat} />
      <div className="border-t border-border p-3 flex items-center justify-between gap-2 bg-card">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => onOpenChange(false)}
          data-testid="button-ai-discard"
        >
          Discard
        </Button>
        <div className="flex items-center justify-end gap-2 flex-nowrap min-w-0">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handlePreview}
            disabled={!canPreview}
            data-testid="button-ai-preview-contract"
            className="whitespace-nowrap shrink-0"
          >
            <Eye className="h-3.5 w-3.5 mr-1.5" /> Preview
          </Button>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => generateContractMutation.mutate()}
            disabled={!canCreate}
            data-testid="button-ai-generate-document"
            className="whitespace-nowrap shrink-0"
          >
            {generateContractMutation.isPending ? (
              <>
                <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" /> Generating…
              </>
            ) : (
              <>
                <FileText className="h-3.5 w-3.5 mr-1.5" /> Generate
              </>
            )}
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={handleCreateClick}
            disabled={!canCreate}
            data-testid="button-ai-create-contract"
            className="whitespace-nowrap shrink-0"
          >
            {createContractMutation.isPending ? (
              <>
                <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" /> Creating…
              </>
            ) : (
              <>
                <CheckCircle2 className="h-3.5 w-3.5 mr-1.5" /> Create
              </>
            )}
          </Button>
        </div>
      </div>
    </div>
  );
}
