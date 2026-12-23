import { Sparkles, CheckCircle2 } from "lucide-react";
import {
  STEP_DEFS,
  type StepNumber,
  labelOf,
  STEP_PILL_LABEL,
} from "@/features/contracts/lib/aiContractChatFields";
import type { AiContractChatState } from "@/features/contracts/hooks/useAiContractChat";

export function DraftPreviewHeader({ chat }: { chat: AiContractChatState }) {
  const {
    nextSteps, draft, hasServerResponded, activeStep, setActiveStep, setManuallyNavigated,
    isEditable, beginEdit,
  } = chat;

  return (
    <div className="p-3 border-b border-border bg-card">
      <div className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
        <Sparkles className="h-3.5 w-3.5 text-primary" /> Draft preview
      </div>
      <div className="text-xs mt-1">
        {(() => {
          const missing = [...nextSteps.required, ...nextSteps.conditional];
          const isEmpty = Object.keys(draft).length === 0;
          // Fresh modal — nothing drafted, no server turn yet.
          if (isEmpty && !hasServerResponded) {
            return (
              <span className="text-muted-foreground">
                Send a message to start drafting
              </span>
            );
          }
          // Server has spoken AND everything's green — really ready.
          if (hasServerResponded && missing.length === 0) {
            return (
              <span className="text-emerald-700 dark:text-emerald-400 flex items-center gap-1">
                <CheckCircle2 className="h-3 w-3" /> Ready to create
              </span>
            );
          }
          // Fields still needed — surface them as clickable chips.
          return (
            <div className="space-y-1.5">
              <span className="text-muted-foreground">
                {missing.length > 0
                  ? `${missing.length} field${missing.length === 1 ? "" : "s"} still needed`
                  : "Drafting…"}
              </span>
              {missing.length > 0 && (
                <div className="flex flex-wrap gap-1" data-testid="missing-fields-chips">
                  {missing.map((k) => {
                    const targetStep =
                      (STEP_DEFS.find((s) => s.fields.includes(k))?.step ?? activeStep) as StepNumber;
                    return (
                      <button
                        key={k}
                        type="button"
                        onClick={() => {
                          setActiveStep(targetStep);
                          setManuallyNavigated(true);
                          if (isEditable(k)) {
                            requestAnimationFrame(() => beginEdit(k));
                          }
                        }}
                        className="text-[10px] px-1.5 py-0.5 rounded border border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200 hover:bg-amber-100 transition-colors"
                        title={`Step ${targetStep} — click to jump and edit`}
                        data-testid={`missing-chip-${k}`}
                      >
                        {labelOf(k)}
                        <span className="ml-1 opacity-60">· {STEP_PILL_LABEL[targetStep]}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })()}
      </div>
    </div>
  );
}
