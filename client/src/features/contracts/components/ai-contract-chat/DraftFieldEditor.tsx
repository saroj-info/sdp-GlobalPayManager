import { Check as CheckIcon, X as XIcon } from "lucide-react";
import { BusinessCombobox } from "@/components/shared/pickers/BusinessCombobox";
import { WorkerCombobox } from "@/components/shared/pickers/WorkerCombobox";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import {
  FIELD_EDITOR,
  humanizeEnum,
  CUSTOM_ROLE_SENTINEL,
} from "@/features/contracts/lib/aiContractChatFields";
import type { AiContractChatState } from "@/features/contracts/hooks/useAiContractChat";

/** Inline editor of one draft field. */
export function DraftFieldEditor({ chat, fieldKey: key }: { chat: AiContractChatState; fieldKey: string }) {
  const {
    editValue, setEditValue, commitField, cancelEdit, editingField, resolvedRefs, draft,
    setResolvedRefs, countries, templatesEnabled, contractTemplates, setDraft, setEditingField,
    roleTitles,
  } = chat;

  const editor = FIELD_EDITOR[key];
  if (!editor) return null;

  switch (editor.type) {
    case "text":
    case "number":
    case "date": {
      const type = editor.type;
      return (
        <div className="flex items-center gap-1 w-full">
          <Input
            type={type}
            value={editValue ?? ""}
            onChange={(e) => setEditValue(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                commitField(key, editValue);
              }
              if (e.key === "Escape") {
                e.preventDefault();
                cancelEdit();
              }
            }}
            autoFocus
            className="h-8 text-sm"
            data-testid={`edit-input-${key}`}
          />
          <Button
            size="icon"
            variant="ghost"
            className="h-7 w-7 shrink-0 text-primary"
            onClick={() => commitField(key, editValue)}
            data-testid={`edit-save-${key}`}
          >
            <CheckIcon className="h-3.5 w-3.5" />
          </Button>
          <Button
            size="icon"
            variant="ghost"
            className="h-7 w-7 shrink-0 text-muted-foreground"
            onClick={cancelEdit}
            data-testid={`edit-cancel-${key}`}
          >
            <XIcon className="h-3.5 w-3.5" />
          </Button>
        </div>
      );
    }
    case "textarea": {
      return (
        <div className="w-full space-y-1">
          <Textarea
            value={editValue ?? ""}
            onChange={(e) => setEditValue(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                e.preventDefault();
                cancelEdit();
              }
            }}
            autoFocus
            rows={3}
            className="text-sm resize-none"
            data-testid={`edit-input-${key}`}
          />
          <div className="flex justify-end gap-1">
            <Button size="sm" variant="ghost" onClick={cancelEdit} className="h-7 text-xs">
              Cancel
            </Button>
            <Button size="sm" onClick={() => commitField(key, editValue)} className="h-7 text-xs">
              Save
            </Button>
          </div>
        </div>
      );
    }
    case "checkbox": {
      return (
        <div className="flex items-center gap-2">
          <Checkbox
            checked={editValue === true}
            onCheckedChange={(v) => commitField(key, v === true)}
            data-testid={`edit-input-${key}`}
          />
          <span className="text-xs text-muted-foreground">{editValue === true ? "Yes" : "No"}</span>
          <Button size="icon" variant="ghost" className="h-6 w-6 ml-auto" onClick={cancelEdit}>
            <XIcon className="h-3 w-3" />
          </Button>
        </div>
      );
    }
    case "select": {
      const opts = editor.options ?? [];
      return (
        <Select
          defaultOpen
          defaultValue={typeof editValue === "string" ? editValue : undefined}
          onValueChange={(v) => commitField(key, v)}
          onOpenChange={(o) => {
            if (!o && editingField === key) cancelEdit();
          }}
        >
          <SelectTrigger className="h-8 text-sm" data-testid={`edit-input-${key}`}>
            <SelectValue placeholder="Select…" />
          </SelectTrigger>
          <SelectContent>
            {opts.map((o) => (
              <SelectItem key={o} value={o}>
                {humanizeEnum(o)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      );
    }
    case "worker": {
      const seededWorkerLabel = resolvedRefs.workerId;
      const [firstName, ...rest] = (seededWorkerLabel ?? "").split(" ");
      return (
        <div className="w-full">
          <WorkerCombobox
            value={typeof editValue === "string" ? editValue : ""}
            businessId={typeof draft.selectedBusinessId === "string" ? draft.selectedBusinessId : undefined}
            includeSdpCandidates={true}
            onChange={(id, worker) => {
              const label = `${worker?.firstName ?? ""} ${worker?.lastName ?? ""}`.trim();
              if (label) setResolvedRefs((p) => ({ ...p, workerId: label }));
              commitField(key, id);
            }}
            initialWorker={
              seededWorkerLabel && typeof editValue === "string"
                ? { id: editValue, firstName, lastName: rest.join(" ") }
                : null
            }
            testId={`edit-input-${key}`}
          />
        </div>
      );
    }
    case "business": {
      return (
        <div className="w-full">
          <BusinessCombobox
            value={typeof editValue === "string" ? editValue : null}
            onChange={(id, b) => {
              if (b?.name) setResolvedRefs((p) => ({ ...p, [key]: b.name }));
              commitField(key, id);
            }}
            testId={`edit-input-${key}`}
          />
        </div>
      );
    }
    case "country": {
      return (
        <Select
          defaultOpen
          defaultValue={typeof editValue === "string" ? editValue : undefined}
          onValueChange={(v) => commitField(key, v)}
          onOpenChange={(o) => {
            if (!o && editingField === key) cancelEdit();
          }}
        >
          <SelectTrigger className="h-8 text-sm" data-testid={`edit-input-${key}`}>
            <SelectValue placeholder="Select country…" />
          </SelectTrigger>
          <SelectContent>
            {countries.map((c: any) => (
              <SelectItem key={c.id} value={c.id}>
                {c.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      );
    }
    case "template": {
      if (!templatesEnabled) {
        return (
          <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
            <span>Set country and employment type first</span>
            <Button size="icon" variant="ghost" className="h-6 w-6" onClick={cancelEdit}>
              <XIcon className="h-3 w-3" />
            </Button>
          </div>
        );
      }
      return (
        <Select
          defaultOpen
          defaultValue={typeof editValue === "string" ? editValue : undefined}
          onValueChange={(v) => commitField(key, v)}
          onOpenChange={(o) => {
            if (!o && editingField === key) cancelEdit();
          }}
        >
          <SelectTrigger className="h-8 text-sm" data-testid={`edit-input-${key}`}>
            <SelectValue placeholder="Select template…" />
          </SelectTrigger>
          <SelectContent>
            {contractTemplates.length === 0 ? (
              <div className="px-2 py-1.5 text-xs text-muted-foreground">No templates for this combination</div>
            ) : (
              contractTemplates.map((t: any) => (
                <SelectItem key={t.id} value={t.id}>
                  {t.name}
                </SelectItem>
              ))
            )}
          </SelectContent>
        </Select>
      );
    }
    case "roleTitle": {
      return (
        <Select
          defaultOpen
          defaultValue={typeof editValue === "string" ? editValue : undefined}
          onValueChange={(v) => {
            if (v === CUSTOM_ROLE_SENTINEL) {
              // Switch to editing customRoleTitle instead. Null the id (the
              // server upserts a new role row on Create Contract). Deferred
              // via setTimeout so this state update lands AFTER Radix's
              // batched onOpenChange(false) → cancelEdit — otherwise the
              // cancel would clobber the switch.
              setDraft((prev) => ({ ...prev, roleTitleId: null }));
              const nextValue = typeof draft.customRoleTitle === "string" ? draft.customRoleTitle : "";
              setTimeout(() => {
                setEditingField("customRoleTitle");
                setEditValue(nextValue);
              }, 0);
              return;
            }
            // Clear customRoleTitle so the picked title wins.
            commitField(key, v, { customRoleTitle: null });
          }}
          onOpenChange={(o) => {
            if (!o && editingField === key) cancelEdit();
          }}
        >
          <SelectTrigger className="h-8 text-sm" data-testid={`edit-input-${key}`}>
            <SelectValue placeholder="Select role title…" />
          </SelectTrigger>
          <SelectContent>
            {roleTitles.map((r: any) => (
              <SelectItem key={r.id} value={r.id}>
                {r.title}
              </SelectItem>
            ))}
            <SelectItem value={CUSTOM_ROLE_SENTINEL}>Custom (free text)…</SelectItem>
          </SelectContent>
        </Select>
      );
    }
    default:
      return null;
  }
}
