import { Checkbox } from "@/components/ui/checkbox";
import type { AiContractChatState } from "@/features/contracts/hooks/useAiContractChat";

// Shown while a new host client is pending, on step 2 and under its summary once the
// chat has moved on, so the choice stays reachable until Create Contract.
export function HostClientLoginCheckbox({ chat }: { chat: AiContractChatState }) {
  const { sendHostClientLogin, setSendHostClientLogin } = chat;

  return (
    <div className="mt-2 flex items-start gap-2 text-xs">
      <Checkbox
        id="ai-send-host-client-login"
        className="mt-0.5"
        checked={sendHostClientLogin}
        onCheckedChange={(checked) => setSendHostClientLogin(checked === true)}
        data-testid="checkbox-ai-send-host-client-login"
      />
      <label htmlFor="ai-send-host-client-login" className="cursor-pointer">
        <span className="font-medium text-foreground">Send login details to this host client</span>
        <span className="block text-muted-foreground">
          Creates a login and emails a temporary password. Leave this off if timesheets are not sent to them.
        </span>
      </label>
    </div>
  );
}
