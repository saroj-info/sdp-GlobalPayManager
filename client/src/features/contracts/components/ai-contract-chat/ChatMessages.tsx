import { Bot, User as UserIcon, Sparkles, Loader2 } from "lucide-react";
import { SAMPLE_PROMPTS_ADMIN, SAMPLE_PROMPTS } from "@/features/contracts/lib/aiContractChat";
import type { AiContractChatState } from "@/features/contracts/hooks/useAiContractChat";

/** The conversation, with the intro and sample prompts. */
export function ChatMessages({ chat }: { chat: AiContractChatState }) {
  const { scrollRef, messages, sendMutation, isAdmin, setInput, textareaRef, pending } = chat;

  return (
    <div ref={scrollRef} className="flex-1 overflow-y-auto p-4 space-y-3">
      {messages.map((m, i) => (
        <div key={i} className={`flex gap-2 ${m.role === "user" ? "justify-end" : "justify-start"}`}>
          {m.role === "assistant" && (
            <div className="flex-shrink-0 w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center mt-0.5">
              <Bot className="h-4 w-4 text-primary" />
            </div>
          )}
          <div
            className={`max-w-[75%] px-3.5 py-2 text-sm whitespace-pre-wrap shadow-sm ${
              m.role === "user"
                ? "bg-primary text-primary-foreground rounded-2xl rounded-br-sm"
                : "bg-muted text-foreground rounded-2xl rounded-bl-sm"
            }`}
            data-testid={`chat-message-${m.role}-${i}`}
          >
            {m.content}
          </div>
          {m.role === "user" && (
            <div className="flex-shrink-0 w-8 h-8 rounded-full bg-muted flex items-center justify-center mt-0.5">
              <UserIcon className="h-4 w-4 text-muted-foreground" />
            </div>
          )}
        </div>
      ))}
      {/* Hero intro — shown only when there are no chat messages yet.
          Replaces the old canned greeting bubble with a cleaner
          welcome + inline sample prompts. Disappears the moment the
          user sends their first message. */}
      {messages.length === 0 && !sendMutation.isPending && (
        <div className="py-2" data-testid="chat-intro">
          <div className="text-center space-y-1.5 mb-5">
            <div className="mx-auto h-11 w-11 rounded-full bg-gradient-to-br from-primary/20 to-primary/5 flex items-center justify-center">
              <Sparkles className="h-5 w-5 text-primary" />
            </div>
            <div className="text-base font-semibold text-foreground">
              Describe the hire and I'll draft it
            </div>
            <div className="text-xs text-muted-foreground max-w-md mx-auto leading-relaxed">
              Rate, dates, whether it's for a client — mention what you know and I'll ask about the rest. Fields on the right update as we go.
            </div>
          </div>
          <div className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider mb-1.5 pl-1">
            Try one of these
          </div>
          <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {(isAdmin ? SAMPLE_PROMPTS_ADMIN : SAMPLE_PROMPTS).map((s) => (
              <li key={s.label}>
                <button
                  type="button"
                  onClick={() => {
                    setInput(s.text);
                    requestAnimationFrame(() => {
                      const el = textareaRef.current;
                      if (!el) return;
                      el.focus();
                      const end = s.text.length;
                      el.setSelectionRange(end, end);
                    });
                  }}
                  className="group w-full h-full text-left rounded-lg border border-border bg-card hover:border-primary/40 hover:bg-primary/[0.03] px-3 py-2.5 transition-all"
                  data-testid={`sample-prompt-${s.label.toLowerCase().replace(/\s+/g, "-")}`}
                >
                  <div className="flex items-center gap-1.5 mb-1">
                    <Sparkles className="h-3 w-3 text-primary opacity-70 group-hover:opacity-100 transition-opacity" />
                    <span className="text-xs font-semibold text-foreground">
                      {s.label}
                    </span>
                  </div>
                  <div className="text-[11px] text-muted-foreground leading-relaxed line-clamp-3">
                    {s.text}
                  </div>
                </button>
              </li>
            ))}
          </ul>
          <div className="text-[10px] text-muted-foreground mt-2 pl-1 leading-relaxed">
            {isAdmin ? (
              <>
                Type <span className="font-mono text-foreground">&</span> for a business, <span className="font-mono text-foreground">@</span> for a worker, <span className="font-mono text-foreground">#</span> for a host client — pickers open as you type.
              </>
            ) : (
              <>
                Replace <span className="font-mono text-foreground">@</span> with a worker name and <span className="font-mono text-foreground">#</span> with a host client — pickers open as you type.
              </>
            )}
          </div>
        </div>
      )}

      {sendMutation.isPending && (
        <div className="flex gap-2 justify-start" data-testid="chat-loading">
          <div className="flex-shrink-0 w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center">
            <Bot className="h-4 w-4 text-primary" />
          </div>
          <div className="rounded-2xl rounded-bl-sm px-3.5 py-2 bg-muted text-muted-foreground text-sm flex items-center gap-2 shadow-sm">
            <Loader2 className="h-3.5 w-3.5 animate-spin" /> Drafting…
          </div>
        </div>
      )}

      {pending
        .filter((q) => q.fieldPath === "workerId" && (!q.candidates || q.candidates.length === 0))
        .map((q) => (
          <div
            key={q.fieldPath}
            className="mt-2 p-3 rounded-lg border border-amber-200 bg-amber-50 text-sm dark:border-amber-900/50 dark:bg-amber-950/30"
            data-testid="pending-worker-email"
          >
            <div className="text-xs font-semibold text-amber-800 dark:text-amber-300 uppercase tracking-wide mb-1">
              Worker email needed
            </div>
            <div className="text-foreground/90 mb-2">{q.question}</div>
            <div className="text-xs text-muted-foreground">
              Reply with the worker's email in the message box below and I'll look them up.
            </div>
          </div>
        ))}
    </div>
  );
}
