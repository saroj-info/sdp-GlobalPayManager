import { Loader2, Send, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Command, CommandList, CommandEmpty, CommandGroup, CommandItem } from "@/components/ui/command";
import { Popover, PopoverTrigger, PopoverContent } from "@/components/ui/popover";
import { Textarea } from "@/components/ui/textarea";
import type { AiContractChatState } from "@/features/contracts/hooks/useAiContractChat";

/** Message box with @worker, #client and &business mentions. */
export function ChatComposer({ chat }: { chat: AiContractChatState }) {
  const {
    mention, setMention, textareaRef, input, setInput, detectMention, handleKeyDown, isAdmin,
    handleSend, sendMutation, stagedMentions, workerMentionQuery, pickMentionWorker, draft,
    hostClientList, pickMentionHostClient, pickMentionCreateNewHostClient, businesses,
    pickMentionBusiness,
  } = chat;

  return (
    <Popover
      open={mention !== null}
      onOpenChange={(o) => {
        if (!o) setMention(null);
      }}
    >
      <PopoverTrigger asChild>
        <div className="border-t border-border p-3 bg-card">
          <div className="flex items-end gap-2">
            <Textarea
              ref={textareaRef}
              value={input}
              onChange={(e) => {
                const value = e.target.value;
                setInput(value);
                detectMention(value, e.target.selectionStart ?? value.length);
              }}
              onKeyDown={handleKeyDown}
              onClick={(e) => {
                // Re-check mention state when cursor moves via click.
                detectMention(
                  e.currentTarget.value,
                  e.currentTarget.selectionStart ?? e.currentTarget.value.length,
                );
              }}
              placeholder={
                isAdmin
                  ? "Type your message (Enter to send · &business · @worker · #host-client)"
                  : "Type your message (Enter to send · @worker · #host-client)"
              }
              rows={2}
              className="resize-none focus-visible:ring-primary/40 focus-visible:ring-2 focus-visible:ring-offset-0"
              data-testid="input-ai-chat"
            />
            <Button
              type="button"
              onClick={handleSend}
              disabled={!input.trim() || sendMutation.isPending}
              className="h-10 w-10 p-0 shrink-0"
              data-testid="button-ai-send"
            >
              {sendMutation.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Send className="h-4 w-4" />
              )}
            </Button>
          </div>
          {(stagedMentions.worker || stagedMentions.hostClient || stagedMentions.business) && (
            <div
              className="mt-1 text-[11px] text-muted-foreground"
              data-testid="pending-mentions-hint"
            >
              Pending mention{[stagedMentions.worker, stagedMentions.hostClient, stagedMentions.business].filter(Boolean).length > 1 ? "s" : ""} — will apply when you send.
            </div>
          )}
        </div>
      </PopoverTrigger>
      <PopoverContent
        side="top"
        align="start"
        sideOffset={6}
        className="p-0 w-[320px]"
        onOpenAutoFocus={(e) => e.preventDefault()}
        data-testid={`mention-popover-${mention?.type ?? ""}`}
      >
        {mention?.type === "worker" && (
          <Command shouldFilter={false}>
            <div className="px-3 py-2 border-b border-border text-xs text-muted-foreground">
              Pick a worker for @{mention.query || "…"}
            </div>
            <CommandList>
              {workerMentionQuery.isFetching && !workerMentionQuery.data ? (
                <div className="flex items-center justify-center gap-2 py-6 text-sm text-muted-foreground">
                  <Loader2 className="h-4 w-4 animate-spin" /> Searching…
                </div>
              ) : (workerMentionQuery.data?.items?.length ?? 0) === 0 ? (
                <CommandEmpty>No workers found.</CommandEmpty>
              ) : (
                <CommandGroup>
                  {(workerMentionQuery.data?.items ?? []).map((w: any) => (
                    <CommandItem
                      key={w.id}
                      value={w.id}
                      onSelect={() => pickMentionWorker(w)}
                    >
                      <div className="flex flex-col">
                        <span>
                          {w.firstName} {w.lastName}
                        </span>
                        {w.email && (
                          <span className="text-xs text-muted-foreground">{w.email}</span>
                        )}
                      </div>
                    </CommandItem>
                  ))}
                </CommandGroup>
              )}
            </CommandList>
          </Command>
        )}
        {mention?.type === "hostClient" && (() => {
          const q = mention.query.toLowerCase();
          // Admins may operate across many businesses; once they've
          // picked one via `&`, only show that business's host clients
          // so a pick from a different tenant can't leak into this
          // contract. Non-admins are already server-scoped to their
          // own business.
          const scopedByBusiness =
            isAdmin && typeof draft.selectedBusinessId === "string";
          const filtered = hostClientList.filter((c: any) => {
            if (q && !(c.name ?? "").toLowerCase().includes(q)) return false;
            if (scopedByBusiness && c.parentBusinessId !== draft.selectedBusinessId) return false;
            return true;
          });
          const canCreateNew = mention.query.trim().length > 0 && filtered.length === 0;
          return (
            <Command shouldFilter={false}>
              <div className="px-3 py-2 border-b border-border text-xs text-muted-foreground">
                Pick a host client for #{mention.query || "…"}
              </div>
              <CommandList>
                {filtered.length === 0 && !canCreateNew && (
                  <CommandEmpty>Type a host client name to search or create…</CommandEmpty>
                )}
                {filtered.length > 0 && (
                  <CommandGroup>
                    {filtered.slice(0, 8).map((c: any) => (
                      <CommandItem
                        key={c.id}
                        value={c.id}
                        onSelect={() => pickMentionHostClient(c)}
                      >
                        {c.name}
                      </CommandItem>
                    ))}
                  </CommandGroup>
                )}
                {canCreateNew && (
                  <CommandGroup heading="No match — create new">
                    <CommandItem
                      value={`__create_new__${mention.query}`}
                      onSelect={() => pickMentionCreateNewHostClient(mention.query)}
                      data-testid="mention-create-new-host-client"
                    >
                      <Sparkles className="h-3.5 w-3.5 mr-2 text-primary" />
                      Create new host client "{mention.query}"
                    </CommandItem>
                  </CommandGroup>
                )}
              </CommandList>
            </Command>
          );
        })()}
        {mention?.type === "business" && (() => {
          const q = mention.query.toLowerCase();
          const filtered = (businesses ?? []).filter(
            (b: any) =>
              b?.isRegistered !== false &&
              (!q || (b.name ?? "").toLowerCase().includes(q)),
          );
          return (
            <Command shouldFilter={false}>
              <div className="px-3 py-2 border-b border-border text-xs text-muted-foreground">
                Pick a business for &{mention.query || "…"}
              </div>
              <CommandList>
                {filtered.length === 0 ? (
                  <CommandEmpty>No businesses match.</CommandEmpty>
                ) : (
                  <CommandGroup>
                    {filtered.slice(0, 8).map((b: any) => (
                      <CommandItem
                        key={b.id}
                        value={b.id}
                        onSelect={() => pickMentionBusiness(b)}
                        data-testid={`mention-business-${b.id}`}
                      >
                        {b.name}
                      </CommandItem>
                    ))}
                  </CommandGroup>
                )}
              </CommandList>
            </Command>
          );
        })()}
      </PopoverContent>
    </Popover>
  );
}
