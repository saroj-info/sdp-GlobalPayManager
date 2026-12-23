import { Check as CheckIcon, Pencil, Sparkles } from "lucide-react";
import { DraftFieldEditor } from "@/features/contracts/components/ai-contract-chat/DraftFieldEditor";
import {
  HostClientLoginCheckbox,
} from "@/features/contracts/components/ai-contract-chat/HostClientLoginCheckbox";
import {
  STEP_DEFS,
  stepIsSkipped,
  isStepComplete,
  STEP_PILL_LABEL,
  labelOf,
  hasValue,
  descriptionOf,
} from "@/features/contracts/lib/aiContractChatFields";
import type { AiContractChatState } from "@/features/contracts/hooks/useAiContractChat";

export function DraftPreviewSteps({ chat }: { chat: AiContractChatState }) {
  const {
    draft, nextSteps, activeRole, activeStep, setActiveStep, setManuallyNavigated,
    serverGateReady, editingField, isEditable, beginEdit, resolveLabel, aiFilledFields,
  } = chat;

  return (
    <div className="flex-1 overflow-y-auto p-3 space-y-3">
      {/* Stepper: 4 pills at the top of the preview pane. Compact
          labels so nothing gets truncated at md widths; the full
          wizard title still appears in the section header + tooltip. */}
      <div className="flex items-center gap-1 pb-1" data-testid="stepper">
        {STEP_DEFS.map((s) => {
          const skipped = stepIsSkipped(s.step, draft);
          const complete = isStepComplete(s.step, draft, nextSteps, activeRole);
          const isActive = activeStep === s.step;
          return (
            <button
              key={s.step}
              type="button"
              onClick={() => {
                setActiveStep(s.step);
                setManuallyNavigated(true);
              }}
              title={s.title}
              className={`flex-1 min-w-0 flex items-center justify-center gap-1.5 px-2 py-1.5 rounded-md border text-xs transition-colors cursor-pointer ${
                isActive
                  ? "border-primary/50 bg-primary/10 text-foreground shadow-sm"
                  : complete
                  ? "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-300 hover:bg-emerald-100/70"
                  : "border-border bg-muted/40 text-muted-foreground hover:bg-muted/60"
              }`}
              data-testid={`step-pill-${s.step}`}
            >
              <span
                className={`w-4 h-4 rounded-full flex items-center justify-center text-[10px] font-semibold shrink-0 ${
                  isActive
                    ? "bg-primary text-primary-foreground"
                    : complete
                    ? "bg-emerald-500 text-white"
                    : "bg-muted text-muted-foreground"
                }`}
              >
                {complete ? <CheckIcon className="h-3 w-3" /> : s.step}
              </span>
              <span className="truncate font-medium">
                {STEP_PILL_LABEL[s.step]}
                {skipped && (
                  <span className="ml-1 text-[9px] font-normal opacity-70">(n/a)</span>
                )}
              </span>
            </button>
          );
        })}
      </div>

      {(() => {
        const stepFields = new Set(
          STEP_DEFS.find((s) => s.step === activeStep)?.fields ?? [],
        );
        const stepOptional = nextSteps.optionalRecommended.filter((k) => stepFields.has(k));
        return (
          <>
      {stepOptional.length > 0 && (
        <details className="text-sm" open={serverGateReady}>
          <summary className="cursor-pointer text-xs font-semibold text-muted-foreground uppercase tracking-wide">
            Optional on this step ({stepOptional.length})
          </summary>
          <ul className="mt-1 space-y-0.5">
            {stepOptional.map((k) => {
              const isEditing = editingField === k;
              return (
                <li key={k}>
                  {isEditing ? (
                    <div className="pl-3.5 py-1">
                      <div className="text-xs text-muted-foreground mb-1">{labelOf(k)}</div>
                      <DraftFieldEditor chat={chat} fieldKey={k} />
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => isEditable(k) && beginEdit(k)}
                      disabled={!isEditable(k)}
                      className={`w-full text-left rounded px-1.5 py-0.5 flex items-center gap-2 transition-colors ${
                        isEditable(k) ? "hover:bg-muted cursor-pointer" : ""
                      }`}
                    >
                      <span className="w-1.5 h-1.5 rounded-full bg-muted-foreground/40 flex-shrink-0" />
                      <span className="flex-1 text-muted-foreground">{labelOf(k)}</span>
                      {isEditable(k) && <Pencil className="h-3 w-3 text-muted-foreground opacity-50" />}
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        </details>
      )}

      {STEP_DEFS.map((section) => {
        if (stepIsSkipped(section.step, draft)) return null;
        const isCurrent = section.step === activeStep;
        const isPast = section.step < activeStep;
        // Future step that isn't active: no extra render below the
        // pill row. When the user clicks a future pill, activeStep
        // becomes that step → isCurrent=true → full body renders.
        if (!isCurrent && !isPast) return null;

        const filledKeys = section.fields.filter((k) => {
          if (k === "remunerationLines") {
            return Array.isArray(draft[k]) && draft[k].length > 0;
          }
          return hasValue(draft[k]);
        });
        const needsHostClientBanner =
          section.step === 2 &&
          draft.isForClient === true &&
          !hasValue(draft.customerBusinessId) &&
          hasValue(draft.clientName);

        // Past step: compact summary that jumps back on click.
        if (isPast) {
          if (filledKeys.length === 0) return null;
          const summary = filledKeys
            .slice(0, 3)
            .map((k) => resolveLabel(k, draft[k]))
            .filter(Boolean)
            .join(" · ");
          const summaryButton = (
            <button
              key={section.step}
              type="button"
              onClick={() => {
                setActiveStep(section.step);
                setManuallyNavigated(true);
              }}
              className="w-full text-left rounded-lg border border-emerald-200 bg-emerald-50 dark:border-emerald-900/50 dark:bg-emerald-950/20 px-2.5 py-1.5 text-xs flex items-center gap-2 hover:bg-emerald-100/70 dark:hover:bg-emerald-900/30 transition-colors"
              data-testid={`past-step-${section.step}`}
            >
              <span className="w-4 h-4 rounded-full bg-emerald-500 flex items-center justify-center shrink-0">
                <CheckIcon className="h-2.5 w-2.5 text-white" />
              </span>
              <span className="font-semibold text-emerald-900 dark:text-emerald-200 shrink-0">
                Step {section.step} · {section.title}
              </span>
              <span className="truncate text-emerald-800/80 dark:text-emerald-300/80">
                {summary}
              </span>
            </button>
          );
          if (!needsHostClientBanner) return summaryButton;
          return (
            <div key={section.step}>
              {summaryButton}
              <HostClientLoginCheckbox chat={chat} />
            </div>
          );
        }

        // Current step — full render.
        return (
          <div key={section.step}>
            <div className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-1.5">
              Step {section.step} · {section.title}
            </div>
            {needsHostClientBanner && (() => {
              const missing: string[] = [];
              if (!hasValue(draft.clientContactEmail)) missing.push("contact email");
              if (!hasValue(draft.clientAddress)) missing.push("address");
              const ready = missing.length === 0;
              return (
                <div
                  className={`mb-2 p-2.5 rounded-lg border text-xs ${
                    ready
                      ? "border-primary/30 bg-primary/5"
                      : "border-amber-300 bg-amber-50 dark:border-amber-900/50 dark:bg-amber-950/30"
                  }`}
                  data-testid="banner-will-create-host-client"
                >
                  <div className="flex items-center gap-1.5 mb-0.5 text-foreground">
                    <Sparkles
                      className={`h-3 w-3 ${
                        ready ? "text-primary" : "text-amber-600 dark:text-amber-400"
                      }`}
                    />
                    <span className="font-semibold">
                      {ready
                        ? "New host client will be created"
                        : "New host client — details still needed"}
                    </span>
                  </div>
                  {ready ? (
                    <div className="text-muted-foreground">
                      "{draft.clientName}" will be added on Create Contract, with{" "}
                      <span className="font-medium text-foreground">
                        {draft.clientContactEmail}
                      </span>{" "}
                      as the contact email.
                    </div>
                  ) : (
                    <div className="text-muted-foreground">
                      To create "{draft.clientName}" as a host client, provide the{" "}
                      {missing.join(" and ")}.
                    </div>
                  )}
                  <HostClientLoginCheckbox chat={chat} />
                </div>
              );
            })()}
            <div className="space-y-0.5">
              {section.displayFields(draft, activeRole).map((key) => {
                const filled =
                  key === "remunerationLines"
                    ? Array.isArray(draft[key]) && draft[key].length > 0
                    : hasValue(draft[key]);

                if (key === "remunerationLines" && filled) {
                  const lines: any[] = draft[key] || [];
                  return (
                    <div key={key} className="text-sm py-1 px-1.5">
                      <div className="text-muted-foreground text-xs mb-1">{labelOf(key)}</div>
                      <ul className="ml-3 text-foreground text-xs space-y-0.5">
                        {lines.map((l, i) => (
                          <li key={i}>
                            {l.description ?? l.type ?? "Line"}: {l.amount ?? "?"} {draft.currency ?? ""} /{" "}
                            {l.frequency ?? "?"}
                          </li>
                        ))}
                      </ul>
                    </div>
                  );
                }

                const isEditing = editingField === key;
                if (isEditing) {
                  return (
                    <div
                      key={key}
                      className="rounded-lg bg-card border border-primary/30 shadow-sm px-2 py-2"
                      data-testid={`edit-row-${key}`}
                    >
                      <div className="text-xs text-muted-foreground mb-1">{labelOf(key)}</div>
                      <DraftFieldEditor chat={chat} fieldKey={key} />
                    </div>
                  );
                }
                return (
                  <div
                    key={key}
                    role="button"
                    tabIndex={isEditable(key) ? 0 : -1}
                    onClick={() => isEditable(key) && beginEdit(key)}
                    onKeyDown={(e) => {
                      if (!isEditable(key)) return;
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        beginEdit(key);
                      }
                    }}
                    className={`group flex items-baseline justify-between gap-2 text-sm rounded px-1.5 py-1 transition-colors ${
                      isEditable(key) ? "hover:bg-card cursor-pointer" : ""
                    }`}
                    data-testid={`row-${key}`}
                  >
                    <div className="text-muted-foreground flex-shrink-0 flex flex-col">
                      <span>{labelOf(key)}</span>
                      {descriptionOf(key) && (
                        <span className="text-[10px] text-muted-foreground/70 leading-tight">
                          {descriptionOf(key)}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5 justify-end min-w-0 flex-1">
                      {filled ? (
                        <span
                          className="text-foreground text-right truncate"
                          title={resolveLabel(key, draft[key])}
                        >
                          {resolveLabel(key, draft[key])}
                        </span>
                      ) : (
                        <span className="text-muted-foreground/60 italic text-right truncate">
                          Not set
                        </span>
                      )}
                      {filled && aiFilledFields.has(key) && (
                        <span className="text-[10px] bg-primary/10 text-primary px-1.5 py-0.5 rounded-full font-semibold shrink-0">
                          AI
                        </span>
                      )}
                      {isEditable(key) && (
                        <Pencil className="h-3 w-3 text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity shrink-0" />
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        );
      })}
          </>
        );
      })()}
    </div>
  );
}
