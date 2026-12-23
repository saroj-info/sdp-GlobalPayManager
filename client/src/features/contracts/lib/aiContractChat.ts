/** AI contract chat: wire types, mentions and sample prompts. */
export interface AiContractChatModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}

export interface PendingQuestion {
  fieldPath: string;
  question: string;
  candidates?: Array<{ id: string; label: string; hint?: string }>;
}

export interface ChecklistState {
  required: string[];
  conditional: string[];
  optionalRecommended: string[];
}

export interface ChatResponse {
  assistantMessage: string;
  proposedFormData: Record<string, any>;
  pendingQuestions: PendingQuestion[];
  aiFilledFieldPaths: string[];
  nextSteps?: ChecklistState;
}

// Deferred effect of an `@` / `#` / `&` pick. Held in local state until the
// user actually sends a message, at which point `applyMentionStage` folds it
// into the committed draft / pins / refs / checklist. See `stagedMentions`.
export type MentionStage = {
  merge: Record<string, any>;               // draft fields to merge in
  clearFromDraft?: string[];                // draft keys to delete first
  refsMerge: Record<string, string>;        // resolvedRefs to merge in
  clearFromRefs?: string[];                 // resolvedRefs keys to delete first
  addToPins: string[];                      // userEditedFieldPaths to add
  removeFromPins?: string[];                // userEditedFieldPaths to delete
  removeFromAiFilled: string[];             // aiFilledFields keys to delete
  removeFromNextSteps: string[];            // nextSteps keys to filter out of every list
};

export function applyMentionStage(
  prev: {
    draft: Record<string, any>;
    refs: Record<string, string>;
    pins: Set<string>;
    aiFilled: Set<string>;
    checklist: ChecklistState;
  },
  stage: MentionStage,
) {
  const draft = { ...prev.draft };
  if (stage.clearFromDraft) for (const k of stage.clearFromDraft) delete draft[k];
  Object.assign(draft, stage.merge);

  const refs = { ...prev.refs };
  if (stage.clearFromRefs) for (const k of stage.clearFromRefs) delete refs[k];
  Object.assign(refs, stage.refsMerge);

  const pins = new Set(prev.pins);
  if (stage.removeFromPins) for (const k of stage.removeFromPins) pins.delete(k);
  for (const k of stage.addToPins) pins.add(k);

  const aiFilled = new Set(prev.aiFilled);
  for (const k of stage.removeFromAiFilled) aiFilled.delete(k);

  const removeSet = new Set(stage.removeFromNextSteps);
  const checklist: ChecklistState = {
    required: prev.checklist.required.filter((k) => !removeSet.has(k)),
    conditional: prev.checklist.conditional.filter((k) => !removeSet.has(k)),
    optionalRecommended: prev.checklist.optionalRecommended.filter((k) => !removeSet.has(k)),
  };

  return { draft, refs, pins, aiFilled, checklist };
}

// Sample prompts shown under the AI's greeting on a fresh modal, to help users
// see what a good first message looks like. Cover the four common shapes:
// annual employee, hourly contractor, client-billed contractor, host-client
// contract. Clicking a sample loads it into the composer for the user to edit.
export const SAMPLE_PROMPTS: Array<{ label: string; text: string }> = [
  {
    label: "Annual employee, fixed term",
    text:
      "Hire @ as Finance Manager in Australia, three-month fixed term starting 1 July 2026, $80k annual salary, two weeks notice.",
  },
  {
    label: "Hourly contractor with timesheets",
    text:
      "Hire @ as a Backend Engineer contractor in the UK, $75/hr, weekly timesheets approved by business, paid every Friday, starting next Monday.",
  },
  {
    label: "Contractor billed to a client",
    text:
      "Hire @ as Senior React Contractor in the US for our client #, $100/hr worker rate, bill the client $180/hr, invoice through SDP, net-30.",
  },
  {
    label: "Fixed-price project for a client",
    text:
      "Hire @ as a Data Analyst in Singapore for our client #, 6-month fixed term starting 1 Aug 2026, fixed price $12,000/month, weekly timesheets approved by client.",
  },
];

// Admin variant — each prompt starts with a `&Business` mention because an
// SDP-internal caller must scope the contract to a specific business before
// worker / host-client resolution can happen. Mirrors the four shapes above.
export const SAMPLE_PROMPTS_ADMIN: Array<{ label: string; text: string }> = [
  {
    label: "Annual employee, fixed term",
    text:
      "For &, hire @ as Finance Manager in Australia, three-month fixed term starting 1 July 2026, $80k annual salary, two weeks notice.",
  },
  {
    label: "Hourly contractor with timesheets",
    text:
      "For &, hire @ as a Backend Engineer contractor in the UK, $75/hr, weekly timesheets approved by business, paid every Friday, starting next Monday.",
  },
  {
    label: "Contractor billed to a client",
    text:
      "For &, hire @ as Senior React Contractor in the US for our client #, $100/hr worker rate, bill the client $180/hr, invoice through SDP, net-30.",
  },
  {
    label: "Fixed-price project for a client",
    text:
      "For &, hire @ as a Data Analyst in Singapore for our client #, 6-month fixed term starting 1 Aug 2026, fixed price $12,000/month, weekly timesheets approved by client.",
  },
];
