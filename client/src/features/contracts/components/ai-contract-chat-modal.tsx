import { useState, useRef, useEffect } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Command, CommandEmpty, CommandGroup, CommandItem, CommandList } from "@/components/ui/command";
import {
  Sparkles,
  Send,
  User as UserIcon,
  Bot,
  Loader2,
  Pencil,
  Check as CheckIcon,
  X as XIcon,
  CheckCircle2,
  Eye,
  FileText,
} from "lucide-react";
import { apiRequest, extractApiErrorMessage, queryClient } from "@/lib/queryClient";
import { describeHostClientLogin } from "@/features/contracts/lib/hostClientLogin";
import { useToast } from "@/hooks/use-toast";
import { WorkerCombobox } from "@/components/shared/pickers/WorkerCombobox";
import { BusinessCombobox } from "@/components/shared/pickers/BusinessCombobox";
import { useAuthenticatedLayout } from "@/contexts/AuthenticatedLayoutContext";
import { useAuth } from "@/hooks/useAuth";
import { describeMissingBusinessDetails, getMissingBusinessDetails } from "@shared/businessProfile";
import { requiresBillingTerms, type BillingTermsAcceptanceInput } from "@shared/billingTerms";
import { BillingTermsDialog, BILLING_TERMS_CURRENT_KEY } from "@/features/contracts/components/billing-terms-dialog";
import { ContractPreviewModal, type PreviewSection, type PreviewRow } from "@/features/contracts/components/contract-preview-modal";
import { ContractDocumentModal, type ContractDocumentSummary } from "@/features/contracts/components/contract-document-modal";

interface AiContractChatModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}

interface PendingQuestion {
  fieldPath: string;
  question: string;
  candidates?: Array<{ id: string; label: string; hint?: string }>;
}

interface ChecklistState {
  required: string[];
  conditional: string[];
  optionalRecommended: string[];
}

interface ChatResponse {
  assistantMessage: string;
  proposedFormData: Record<string, any>;
  pendingQuestions: PendingQuestion[];
  aiFilledFieldPaths: string[];
  nextSteps?: ChecklistState;
}

// Deferred effect of an `@` / `#` / `&` pick. Held in local state until the
// user actually sends a message, at which point `applyMentionStage` folds it
// into the committed draft / pins / refs / checklist. See `stagedMentions`.
type MentionStage = {
  merge: Record<string, any>;               // draft fields to merge in
  clearFromDraft?: string[];                // draft keys to delete first
  refsMerge: Record<string, string>;        // resolvedRefs to merge in
  clearFromRefs?: string[];                 // resolvedRefs keys to delete first
  addToPins: string[];                      // userEditedFieldPaths to add
  removeFromPins?: string[];                // userEditedFieldPaths to delete
  removeFromAiFilled: string[];             // aiFilledFields keys to delete
  removeFromNextSteps: string[];            // nextSteps keys to filter out of every list
};

function applyMentionStage(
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

// Human labels for every wizard-tracked field the AI can fill. Used both by
// the draft preview and the "Still needed" checklist. Labels match the manual
// wizard's UI verbatim (contract-wizard-modal.tsx) so the chat question
// vocabulary matches what the user sees in the draft preview and on Edit.
const FIELD_LABEL: Record<string, string> = {
  workerId: "Worker",
  selectedBusinessId: "Business",
  onBehalf: "Creating on behalf of a business",
  thirdPartyBusinessId: "Third-party vendor",
  sdpEntityId: "SDP entity",
  contractName: "Contract Name",
  countryId: "Work Location",
  employmentType: "Engagement Type",
  roleTitleId: "Role Title",
  customRoleTitle: "Custom Role Title",
  roleDescription: "Role Description",
  templateId: "Contract Template",
  contractorCompliance: "Contractor Compliance Service",
  noticePeriodDays: "Notice Period (Days)",
  rateType: "Pay Mode",
  rate: "Worker Rate",
  currency: "Currency",
  rateStructure: "Rate Structure",
  totalPackageValue: "Total Annual Package (CTC)",
  remunerationLines: "Remuneration lines",
  startDate: "Start Date",
  endDate: "End Date",
  requiresTimesheet: "Worker must submit timesheets",
  timesheetFrequency: "Timesheet Frequency",
  payFrequency: "Pay Frequency",
  timesheetCalculationMethod: "Period Calculation Method",
  timesheetApproverRole: "Who approves submitted timesheets?",
  paymentScheduleType: "Payment Schedule",
  paymentDay: "Specific Payment Day",
  paymentDaysAfterPeriod: "Days After Period End",
  paymentHolidayRule: "Pay on previous working day if holiday",
  isForClient: "Customer Work",
  customerBusinessId: "Host Client",
  clientName: "Host Client Name (Auto-filled)",
  clientContactName: "Contact Name",
  clientAddress: "Address",
  clientCity: "Client City",
  clientCountry: "Client Country",
  clientContactEmail: "Contact Email (Auto-filled)",
  clientContactPhone: "Client Contact Phone",
  billingMode: "Customer Invoicing",
  invoiceCustomer: "Invoice customer",
  clientBillingType: "Billing Type",
  customerBillingRate: "Client Rate",
  customerBillingRateType: "Billing Basis",
  customerCurrency: "Client Currency",
  fixedBillingAmount: "Fixed Billing Amount",
  fixedBillingFrequency: "Billing Frequency",
  invoicingFrequency: "Invoicing Frequency",
  paymentTerms: "Payment Terms (Days)",
  projectRateLines: "Multiple Rate Lines",
  purchaseOrderLines: "PO / SOW Lines",
  tierDiscounts: "Tier discounts",
};

const labelOf = (key: string) => FIELD_LABEL[key] ?? key;

// Optional inline descriptions rendered under a field's label in the draft
// preview, for fields whose meaning isn't self-evident from the label alone.
const FIELD_DESCRIPTION: Record<string, string> = {
  isForClient: "Worker provides services for one of your customers",
};

const descriptionOf = (key: string): string | undefined => FIELD_DESCRIPTION[key];

// Four steps mirroring the manual wizard's data-entry steps. The AI is told
// about these via the primer's STEPPED CONVERSATION block and per-turn
// "currentStep" annotation, so its questions bias toward the current step.
// Extraction remains unbounded — later-step values land in the draft and
// stay hidden until we advance to that step.
type StepNumber = 1 | 2 | 3 | 4;
type StepDef = {
  step: StepNumber;
  title: string;
  fields: string[];
  // Draft-side required-field predicate. Mirrors the server's computeChecklist
  // rules relevant to this step so the client can decide "is this step done"
  // without a server round-trip (empty checklist on fresh modal doesn't lie).
  required: (draft: Record<string, any>, userType: string | undefined) => string[];
  // Curated list of field keys to always render as rows in the CURRENT step's
  // body — filled or not. Empty values show a "Not set" placeholder so the
  // user can see what the step is asking for before typing anything.
  displayFields: (draft: Record<string, any>, userType: string | undefined) => string[];
};

const STEP_DEFS: StepDef[] = [
  {
    step: 1,
    title: "Worker & Location",
    fields: [
      "workerId",
      "selectedBusinessId",
      "onBehalf",
      "countryId",
      "employmentType",
      "contractorCompliance",
      "thirdPartyBusinessId",
      "sdpEntityId",
      "contractName",
    ],
    required: (_draft, userType) => {
      const base = ["workerId", "countryId", "employmentType"];
      if (userType === "sdp_internal") base.push("selectedBusinessId");
      return base;
    },
    displayFields: (draft, userType) => {
      const list: string[] = ["workerId"];
      if (userType === "sdp_internal") list.push("selectedBusinessId");
      list.push("countryId", "employmentType");
      // Show extra Step-1 fields only if the AI/user has already set them, so
      // the empty state stays clean.
      for (const k of ["onBehalf", "contractorCompliance", "thirdPartyBusinessId", "sdpEntityId", "contractName"]) {
        if (hasValue(draft[k])) list.push(k);
      }
      return list;
    },
  },
  {
    step: 2,
    title: "Customer Details",
    fields: [
      "isForClient",
      "customerBusinessId",
      "clientName",
      "clientContactName",
      "clientContactEmail",
      "clientAddress",
      "clientCity",
      "clientCountry",
      "clientContactPhone",
    ],
    // isForClient must be resolved before we can call Step 2 complete.
    // Returning it here (for undefined) makes draftMissing=true in
    // isStepComplete. stepIsSkipped upstream short-circuits the false case.
    required: (draft) => {
      if (draft.isForClient !== true) return ["isForClient"];
      if (hasValue(draft.customerBusinessId)) return [];
      return ["clientName", "clientContactEmail", "clientAddress"];
    },
    displayFields: (draft) => {
      const list: string[] = ["isForClient"];
      if (draft.isForClient !== true) return list;
      if (hasValue(draft.customerBusinessId)) {
        list.push("customerBusinessId");
        return list;
      }
      list.push("clientName", "clientContactName", "clientContactEmail", "clientAddress");
      // Optional address extras — shown only if already set to keep the
      // create-new-host-client rows focused.
      for (const k of ["clientCity", "clientCountry", "clientContactPhone"]) {
        if (hasValue(draft[k])) list.push(k);
      }
      return list;
    },
  },
  {
    step: 3,
    title: "Billing Setup",
    fields: [
      "billingMode",
      "invoiceCustomer",
      "clientBillingType",
      "customerBillingRate",
      "customerBillingRateType",
      "customerCurrency",
      "fixedBillingAmount",
      "fixedBillingFrequency",
      "invoicingFrequency",
      "paymentTerms",
    ],
    required: (draft) => {
      if (draft.isForClient !== true) return ["isForClient"];
      // invoicingFrequency is auto-set to "monthly" on Create; the wizard has
      // no user input for it either. Omit from the client's step-complete check.
      const list: string[] = ["billingMode", "clientBillingType", "paymentTerms"];
      if (draft.clientBillingType === "rate_based") {
        list.push("customerBillingRate", "customerBillingRateType", "customerCurrency");
      } else if (draft.clientBillingType === "fixed_price") {
        list.push("fixedBillingAmount", "fixedBillingFrequency");
      }
      return list;
    },
    displayFields: (draft) => {
      const list: string[] = ["billingMode", "clientBillingType"];
      if (draft.clientBillingType === "rate_based") {
        list.push("customerBillingRate", "customerBillingRateType", "customerCurrency");
      } else if (draft.clientBillingType === "fixed_price") {
        list.push("fixedBillingAmount", "fixedBillingFrequency");
      }
      // invoicingFrequency intentionally omitted — the manual wizard doesn't
      // expose it either; createContractMutation forces "monthly" on Create.
      list.push("paymentTerms");
      return list;
    },
  },
  {
    step: 4,
    title: "Contract Details",
    fields: [
      "customRoleTitle",
      "roleTitleId",
      "roleDescription",
      "templateId",
      "startDate",
      "endDate",
      "rateType",
      "rate",
      "currency",
      "rateStructure",
      "totalPackageValue",
      "remunerationLines",
      "projectRateLines",
      "purchaseOrderLines",
      "tierDiscounts",
      "requiresTimesheet",
      "timesheetFrequency",
      "payFrequency",
      "timesheetCalculationMethod",
      "timesheetApproverRole",
      "paymentScheduleType",
      "paymentDay",
      "paymentDaysAfterPeriod",
      "paymentHolidayRule",
      "noticePeriodDays",
    ],
    required: (draft) => {
      const list: string[] = ["roleDescription", "templateId", "startDate", "rateType", "rate", "currency"];
      const requiresTimesheet =
        draft.requiresTimesheet === true ||
        draft.rateType === "hourly" ||
        draft.rateType === "daily";
      if (requiresTimesheet) {
        list.push("timesheetFrequency", "timesheetApproverRole", "paymentScheduleType");
        if (draft.paymentScheduleType === "specific_day") list.push("paymentDay");
        if (draft.paymentScheduleType === "days_after") list.push("paymentDaysAfterPeriod");
      }
      if (draft.employmentType === "casual" || draft.employmentType === "fixed_term") {
        list.push("endDate");
      }
      return list;
    },
    displayFields: (draft) => {
      const list: string[] = ["templateId"];
      // Role Title — mutually exclusive with Custom Role Title, mirroring the
      // wizard's dropdown-vs-free-text pattern. Show whichever is populated;
      // if neither is set, show the roleTitleId row as an unfilled placeholder
      // (the AI's role-title upsert flow eventually fills one or the other).
      if (hasValue(draft.customRoleTitle)) {
        list.push("customRoleTitle");
      } else {
        list.push("roleTitleId");
      }
      list.push(
        "roleDescription",
        "startDate",
        "endDate",
        "rateType",
        "rateStructure",
        "rate",
        "currency",
      );
      // Show totalPackageValue only when relevant (annual rateType).
      if (draft.rateType === "annual" || hasValue(draft.totalPackageValue)) {
        list.push("totalPackageValue");
      }
      list.push("requiresTimesheet");
      const requiresTimesheet =
        draft.requiresTimesheet === true ||
        draft.rateType === "hourly" ||
        draft.rateType === "daily";
      if (requiresTimesheet) {
        list.push("timesheetFrequency", "payFrequency", "timesheetApproverRole", "paymentScheduleType");
        if (draft.paymentScheduleType === "specific_day") list.push("paymentDay");
        if (draft.paymentScheduleType === "days_after") list.push("paymentDaysAfterPeriod");
      }
      list.push("noticePeriodDays");
      // Show any other Step-4 fields the AI has set that aren't already in the list.
      // remunerationLines / projectRateLines / purchaseOrderLines are complex
      // arrays — never render placeholder rows for them; only show when set.
      for (const k of ["remunerationLines", "projectRateLines", "purchaseOrderLines", "tierDiscounts", "timesheetCalculationMethod", "paymentHolidayRule"]) {
        if (hasValue(draft[k]) && !list.includes(k)) list.push(k);
      }
      return list;
    },
  },
];

// Step 2/3 collapse to "not applicable" ONLY when the user (or AI) has
// definitively committed isForClient=false. An undefined value means the
// client-vs-internal question hasn't been answered yet — those steps stay
// pending, not silently skipped-with-a-checkmark.
const stepIsSkipped = (step: StepNumber, draft: Record<string, any>): boolean =>
  (step === 2 || step === 3) && draft.isForClient === false;

// Step completeness — a step is complete when (a) every draft-required field
// for that step is filled AND (b) no server-side checklist entry overlaps
// with the step's field set. AND-ing both signals keeps the stepper honest
// on a fresh modal (server checklist is [], but draft is empty too).
function isStepComplete(
  step: StepNumber,
  draft: Record<string, any>,
  nextSteps: ChecklistState,
  userType: string | undefined,
): boolean {
  if (stepIsSkipped(step, draft)) return true;
  const def = STEP_DEFS.find((s) => s.step === step);
  if (!def) return false;
  const draftMissing = def.required(draft, userType).some((k) => !hasValue(draft[k]));
  if (draftMissing) return false;
  const stepFields = new Set(def.fields);
  const stillNeeded = [...nextSteps.required, ...nextSteps.conditional];
  return stillNeeded.every((k) => !stepFields.has(k));
}

// Next step in the sequence, skipping non-applicable steps.
function nextStep(current: StepNumber, draft: Record<string, any>): StepNumber {
  let n = (current + 1) as number;
  while (n <= 4 && stepIsSkipped(n as StepNumber, draft)) n += 1;
  return (n > 4 ? 4 : n) as StepNumber;
}

type EditorType =
  | "text"
  | "number"
  | "date"
  | "textarea"
  | "checkbox"
  | "select"
  | "worker"
  | "business"
  | "country"
  | "template"
  | "roleTitle";

const FIELD_EDITOR: Record<string, { type: EditorType; options?: string[] }> = {
  contractName: { type: "text" },
  clientName: { type: "text" },
  clientContactName: { type: "text" },
  clientAddress: { type: "text" },
  clientCity: { type: "text" },
  clientCountry: { type: "text" },
  clientContactEmail: { type: "text" },
  clientContactPhone: { type: "text" },
  customRoleTitle: { type: "text" },
  sdpEntityId: { type: "text" },
  timesheetCalculationMethod: { type: "text" },
  rate: { type: "number" },
  totalPackageValue: { type: "number" },
  customerBillingRate: { type: "number" },
  fixedBillingAmount: { type: "number" },
  noticePeriodDays: { type: "number" },
  paymentDaysAfterPeriod: { type: "number" },
  startDate: { type: "date" },
  endDate: { type: "date" },
  roleDescription: { type: "textarea" },
  onBehalf: { type: "checkbox" },
  contractorCompliance: { type: "checkbox" },
  requiresTimesheet: { type: "checkbox" },
  isForClient: { type: "checkbox" },
  invoiceCustomer: { type: "checkbox" },
  paymentHolidayRule: { type: "checkbox" },
  employmentType: {
    type: "select",
    // Wizard's engagementType list (contract-wizard-modal.tsx:732-821). "employee"
    // is NOT a valid backend enum — use "permanent" for salaried employees.
    options: [
      "contractor",
      "permanent",
      "fixed_term",
      "casual",
      "zero_hours",
      "at_will",
      "gig_worker",
      "on_call",
      "seasonal",
      "part_time",
      "third_party_worker",
    ],
  },
  rateType: { type: "select", options: ["hourly", "daily", "annual"] },
  rateStructure: { type: "select", options: ["single", "multiple"] },
  currency: { type: "select", options: ["AUD", "NZD", "USD", "GBP", "SGD", "CAD", "EUR", "INR", "PHP", "JPY"] },
  customerCurrency: { type: "select", options: ["USD", "AUD", "GBP", "EUR", "CAD", "NZD", "SGD", "JPY"] },
  billingMode: {
    type: "select",
    // Includes "direct" for internal contracts (wizard sets this silently) so
    // the inline editor can round-trip a value the AI wrote for an
    // internal-work draft. Wizard's user-facing radios show only the other three.
    options: ["direct", "invoice_separately", "invoice_through_platform", "auto_invoice"],
  },
  clientBillingType: { type: "select", options: ["rate_based", "fixed_price"] },
  customerBillingRateType: { type: "select", options: ["hourly", "daily"] },
  fixedBillingFrequency: { type: "select", options: ["weekly", "fortnightly", "monthly", "per_project"] },
  paymentTerms: { type: "select", options: ["0", "7", "14", "30", "45", "60", "90"] },
  timesheetFrequency: { type: "select", options: ["weekly", "fortnightly", "semi_monthly", "monthly"] },
  payFrequency: { type: "select", options: ["weekly", "fortnightly", "semi_monthly", "monthly"] },
  paymentScheduleType: { type: "select", options: ["days_after", "specific_day"] },
  paymentDay: {
    type: "select",
    // DAY OF WEEK, mirroring the wizard's "Specific Payment Day" select
    // (contract-wizard-modal.tsx:2738-2757). Not a day-of-month number.
    options: ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"],
  },
  timesheetApproverRole: { type: "select", options: ["sdp", "business", "host_client"] },
  workerId: { type: "worker" },
  selectedBusinessId: { type: "business" },
  customerBusinessId: { type: "business" },
  thirdPartyBusinessId: { type: "business" },
  countryId: { type: "country" },
  templateId: { type: "template" },
  roleTitleId: { type: "roleTitle" },
};

function hasValue(v: unknown): boolean {
  if (v === undefined || v === null) return false;
  if (typeof v === "string") return v.trim().length > 0;
  if (Array.isArray(v)) return v.length > 0;
  return true;
}

function displayValue(v: any): string {
  if (v === true) return "Yes";
  if (v === false) return "No";
  if (v === null || v === undefined || v === "") return "";
  return String(v);
}

function humanizeEnum(v: string): string {
  return v
    .split("_")
    .map((w) => (w ? w.charAt(0).toUpperCase() + w.slice(1) : w))
    .join(" ");
}

const CUSTOM_ROLE_SENTINEL = "__custom_role__";

// Compact stepper pill labels — the full wizard titles are too long to fit
// four pills across the preview pane at md widths and get truncated to
// "Worker &…" / "Custome…". Use one-word labels on the pill and keep the
// full title in the section header + pill tooltip.
const STEP_PILL_LABEL: Record<StepNumber, string> = {
  1: "Worker",
  2: "Client",
  3: "Billing",
  4: "Contract",
};

// Sample prompts shown under the AI's greeting on a fresh modal, to help users
// see what a good first message looks like. Cover the four common shapes:
// annual employee, hourly contractor, client-billed contractor, host-client
// contract. Clicking a sample loads it into the composer for the user to edit.
const SAMPLE_PROMPTS: Array<{ label: string; text: string }> = [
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
const SAMPLE_PROMPTS_ADMIN: Array<{ label: string; text: string }> = [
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

export function AiContractChatModal({ open, onOpenChange }: AiContractChatModalProps) {
  const { toast } = useToast();
  const { countries } = useAuthenticatedLayout();
  const { activeRole, user } = useAuth();
  const isAdmin = activeRole === "sdp_internal";

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState<Record<string, any>>({});
  // Field paths the user manually committed via the inline preview editor.
  // These are the ONLY fields the AI merge skips — conversational updates
  // ("actually make end date Dec 24") against AI-set fields always apply.
  const [userEditedFieldPaths, setUserEditedFieldPaths] = useState<Set<string>>(new Set());
  const [aiFilledFields, setAiFilledFields] = useState<Set<string>>(new Set());
  const [pending, setPending] = useState<PendingQuestion[]>([]);
  const [nextSteps, setNextSteps] = useState<ChecklistState>({ required: [], conditional: [], optionalRecommended: [] });
  // Flipped true the first time the AI turn resolves. Gates Create Contract
  // so a user can't click through on a fresh modal (where nextSteps is empty
  // by default — which would otherwise LOOK "ready").
  const [hasServerResponded, setHasServerResponded] = useState(false);
  const [input, setInput] = useState("");
  // Which step (1-4) the user is currently viewing. Mirrors the wizard's
  // 4 data-entry steps and is passed to the AI so questions bias toward it.
  const [activeStep, setActiveStep] = useState<StepNumber>(1);
  // Flipped true when the user manually navigates via a pill or past-summary
  // click. While true, auto-advance is disabled so a click-back doesn't get
  // yanked forward again. Reset on send (new turn resumes natural flow) and
  // on modal close.
  const [manuallyNavigated, setManuallyNavigated] = useState(false);
  // Mention state — active while a `@` (worker), `#` (host client), or `&`
  // (business, sdp_internal only) popover is open in the composer. Null when
  // no popover is open.
  const [mention, setMention] = useState<
    | null
    | { type: "worker" | "hostClient" | "business"; triggerIndex: number; query: string }
  >(null);

  // Inline-edit state — one field open at a time keeps the mental model simple.
  const [editingField, setEditingField] = useState<string | null>(null);
  const [editValue, setEditValue] = useState<any>(undefined);

  // Cache of human labels for id-typed fields the user has picked in the
  // modal (worker, business, template, roleTitle). Countries live in the
  // authenticated-layout context; businesses/templates/role titles are
  // sourced from react-query below.
  const [resolvedRefs, setResolvedRefs] = useState<Record<string, string>>({});
  // SDP billing terms: collected at Create time (not a draft field). Cleared when
  // the billing mode changes and on close; the server enforces the rule.
  const [billingTermsAcceptance, setBillingTermsAcceptance] = useState<BillingTermsAcceptanceInput | null>(null);
  const [billingTermsDialogOpen, setBillingTermsDialogOpen] = useState(false);
  // "Send login details to this host client", off by default. Kept out of the draft: the
  // model must not set it. The ref carries the outcome to the final success toast.
  const [sendHostClientLogin, setSendHostClientLogin] = useState(false);
  const hostClientLoginOutcome = useRef<ReturnType<typeof describeHostClientLogin> | null>(null);
  useEffect(() => {
    setBillingTermsAcceptance(null);
  }, [draft.billingMode, draft.isForClient, draft.selectedBusinessId]);

  // Staged @/#/& picks — a mention chosen from a popover writes its intended
  // effect here, NOT directly into `draft` / `resolvedRefs` / `userEditedFieldPaths`.
  // The staged effect is committed only when the user actually sends a message
  // (see `handleSend`). This prevents the "pick @Bob without sending →
  // preview already shows Bob" class of bugs — the draft only advances when
  // the AI has been told about it. Re-picking the same symbol replaces its
  // prior stage. `pickMentionCreateNewHostClient` deliberately bypasses this
  // (it's an explicit create action, not a resolve).
  const [stagedMentions, setStagedMentions] = useState<{
    worker: MentionStage | null;
    hostClient: MentionStage | null;
    business: MentionStage | null;
  }>({ worker: null, hostClient: null, business: null });

  // Preview modal state — structured 4-step summary built locally from the
  // draft. No API round-trip; safe to open any time the draft has content.
  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewSections, setPreviewSections] = useState<PreviewSection[]>([]);
  const [previewHeaderSubtitle, setPreviewHeaderSubtitle] = useState<string | undefined>(undefined);
  // Document modal state — populated after Generate Document renders the
  // contract text (no DB write). When the user then clicks Create, the
  // most-recent rendered content is auto-attached to the new contract row.
  const [documentOpen, setDocumentOpen] = useState(false);
  const [documentContent, setDocumentContent] = useState("");
  const [documentSummary, setDocumentSummary] = useState<ContractDocumentSummary>({});

  const scrollRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const { data: businesses = [] } = useQuery<any[]>({
    queryKey: ["/api/businesses"],
    enabled: open,
  });

  const { data: roleTitles = [] } = useQuery<any[]>({
    queryKey: ["/api/role-titles"],
    enabled: open,
  });

  const templatesEnabled = !!draft.countryId && !!draft.employmentType;
  const { data: contractTemplates = [] } = useQuery<any[]>({
    queryKey: [`/api/contract-templates/country/${draft.countryId}?employmentType=${draft.employmentType}`],
    enabled: open && templatesEnabled,
  });

  // Worker search for the `@` mention popover in the composer. Fetches only
  // while the mention is active; scoped to draft.selectedBusinessId when set
  // (SDP-internal — otherwise the server derives scope from the JWT).
  const mentionWorkerBiz = typeof draft.selectedBusinessId === "string" ? draft.selectedBusinessId : undefined;
  const workerMentionQuery = useQuery<{ items: any[] }>({
    queryKey: [
      "/api/workers/list",
      { search: mention?.query ?? "", businessId: mentionWorkerBiz, pageSize: 8, mode: "mention" },
    ],
    queryFn: async () => {
      const qs = new URLSearchParams();
      qs.set("page", "1");
      qs.set("pageSize", "8");
      qs.set("sortBy", "name"); // the list endpoint defaults to newest first
      if (mention?.query) qs.set("search", mention.query);
      if (mentionWorkerBiz) qs.set("businessId", mentionWorkerBiz);
      return (await apiRequest("GET", `/api/workers/list?${qs.toString()}`)).json();
    },
    enabled: open && mention?.type === "worker",
  });

  // Host-clients list for the `#` mention popover. Small list — fetched once
  // and filtered client-side by mention.query.
  const { data: hostClientList = [] } = useQuery<any[]>({
    queryKey: ["/api/businesses/host-clients"],
    enabled: open && mention?.type === "hostClient",
  });

  // Reset when the modal is opened for a fresh session. No canned greeting
  // bubble — the hero intro card below the chat list handles the welcome
  // state until the user sends their first message.
  useEffect(() => {
    if (!open) {
      setMessages([]);
      setDraft({});
      setUserEditedFieldPaths(new Set());
      setAiFilledFields(new Set());
      setPending([]);
      setNextSteps({ required: [], conditional: [], optionalRecommended: [] });
      setHasServerResponded(false);
      setInput("");
      setEditingField(null);
      setEditValue(undefined);
      setResolvedRefs({});
      setBillingTermsAcceptance(null);
      setBillingTermsDialogOpen(false);
      setSendHostClientLogin(false);
      hostClientLoginOutcome.current = null;
      setActiveStep(1);
      setManuallyNavigated(false);
      setMention(null);
      setStagedMentions({ worker: null, hostClient: null, business: null });
      setPreviewOpen(false);
      setPreviewSections([]);
      setPreviewHeaderSubtitle(undefined);
      setDocumentOpen(false);
      setDocumentContent("");
      setDocumentSummary({});
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => {
    if (open) {
      requestAnimationFrame(() => textareaRef.current?.focus());
    }
  }, [open]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages]);

  // Auto-advance: when the current step's required fields are satisfied, bump
  // to the next applicable step. Skips Steps 2 & 3 for internal contracts.
  useEffect(() => {
    if (manuallyNavigated) return;
    if (activeStep >= 4) return;
    if (isStepComplete(activeStep, draft, nextSteps, activeRole)) {
      const next = nextStep(activeStep, draft);
      if (next > activeStep) setActiveStep(next);
    }
  }, [activeStep, draft, nextSteps, activeRole, manuallyNavigated]);

  const sendMutation = useMutation({
    mutationFn: async ({
      historySnapshot,
      currentDraft,
      editedPaths,
    }: {
      historySnapshot: ChatMessage[];
      currentDraft: Record<string, any>;
      editedPaths: string[];
    }) => {
      const resp = await apiRequest("POST", "/api/ai/contract-draft", {
        messages: historySnapshot,
        currentDraft,
        currentStep: activeStep,
        userEditedFieldPaths: editedPaths,
      });
      const data: ChatResponse = await resp.json();
      return data;
    },
    onSuccess: (data) => {
      setMessages((prev) => [...prev, { role: "assistant", content: data.assistantMessage || "…" }]);
      setDraft((prev) => {
        const next = { ...prev };
        for (const [k, v] of Object.entries(data.proposedFormData || {})) {
          // Only fields the user manually typed into the inline preview
          // editor stay pinned. AI-set fields are unconditionally overwritten
          // so the user can conversationally correct them ("change end date
          // to Dec 24" against an earlier AI-set Nov 20 must apply).
          if (userEditedFieldPaths.has(k)) continue;
          next[k] = v;
        }
        return next;
      });
      const filled = Array.isArray(data.aiFilledFieldPaths) ? data.aiFilledFieldPaths : [];
      setAiFilledFields((prev) => {
        const next = new Set(prev);
        filled.forEach((f) => next.add(f));
        return next;
      });
      setPending(Array.isArray(data.pendingQuestions) ? data.pendingQuestions : []);
      if (data.nextSteps) {
        setNextSteps({
          required: Array.isArray(data.nextSteps.required) ? data.nextSteps.required : [],
          conditional: Array.isArray(data.nextSteps.conditional) ? data.nextSteps.conditional : [],
          optionalRecommended: Array.isArray(data.nextSteps.optionalRecommended) ? data.nextSteps.optionalRecommended : [],
        });
      }
      // Now that the server has spoken, Create Contract can be gated on the
      // server's checklist instead of the initial empty state.
      setHasServerResponded(true);
      // A completed chat turn resumes the natural forward-flow of auto-advance;
      // any prior manual pin was for reviewing, not for pinning through a turn.
      setManuallyNavigated(false);
      requestAnimationFrame(() => textareaRef.current?.focus());
    },
    onError: (err: any) => {
      const msg = extractApiErrorMessage(err, "Try again in a moment.");
      // A daily-limit refusal is a complete sentence on its own; only prefix
      // the "couldn't reach" framing for genuine transport/service errors.
      const bubble = msg.includes("daily AI usage limit") ? msg : `I couldn't reach the AI service. ${msg}`;
      setMessages((prev) => [
        ...prev,
        { role: "assistant", content: bubble },
      ]);
      toast({ title: "Couldn't reach the AI", description: msg, variant: "destructive" });
      requestAnimationFrame(() => textareaRef.current?.focus());
    },
  });

  // Shared payload transform. Used by Create, Generate Document, and Preview
  // paths so the same field-strip / rename / coerce rules apply everywhere —
  // preview must see the same shape the server will actually persist.
  // Returns the raw effectiveDraft too so callers can look up business/worker
  // context (preview summary, generate-document businessId resolution).
  async function buildContractPayload(acceptanceOverride?: BillingTermsAcceptanceInput | null): Promise<{
    contractPayload: Record<string, any>;
    effectiveDraft: Record<string, any>;
  }> {
    // The acceptance handed in by the dialog wins over state, because mutate()
    // runs with the options of the last render (state not yet updated).
    const acceptance = acceptanceOverride ?? billingTermsAcceptance;
    let effectiveDraft = draft;

    // If this is a client-facing contract and the host client hasn't been
    // resolved yet (AI only had a name, not a UUID), create the host client
    // first — mirroring the wizard's create-then-attach pattern in
    // contract-wizard-modal.tsx:96-128. Keeps the "no writes from the AI"
    // invariant intact — the write happens under a real user click.
    const needsHostClient =
      draft.isForClient === true &&
      !hasValue(draft.customerBusinessId) &&
      hasValue(draft.clientName);

    if (needsHostClient) {
      const hcPayload: Record<string, any> = {
        name: draft.clientName,
        contactEmail: draft.clientContactEmail || undefined,
        contactName: draft.clientContactName || undefined,
        address: draft.clientAddress || undefined,
        sendLogin: sendHostClientLogin,
      };
      // For business_user callers the server forces parentBusinessId from
      // the JWT; sdp_internal callers must supply it via selectedBusinessId.
      if (draft.selectedBusinessId) hcPayload.parentBusinessId = draft.selectedBusinessId;

      const hcResp = await apiRequest("POST", "/api/businesses/host-clients", hcPayload);
      const hostClient = await hcResp.json();
      hostClientLoginOutcome.current = describeHostClientLogin(sendHostClientLogin, hostClient);
      // Mirror the freshly-created host client's snapshot fields back onto
      // the draft — clientName / clientContactEmail / clientAddress are
      // snapshot columns on the contract row read directly by the wizard's
      // edit view (no join fallback there).
      effectiveDraft = {
        ...draft,
        customerBusinessId: hostClient.id,
        clientName: draft.clientName || hostClient.name || "",
        clientContactEmail: draft.clientContactEmail || hostClient.contactEmail || "",
        clientAddress: draft.clientAddress || hostClient.address || "",
        ...(draft.clientContactName || hostClient.contactName
          ? { clientContactName: draft.clientContactName || hostClient.contactName }
          : {}),
      };
      // Persist in local state so a subsequent /api/contracts retry doesn't
      // re-create the host client.
      setDraft(effectiveDraft);
      setResolvedRefs((p) => ({ ...p, customerBusinessId: hostClient.name }));
      queryClient.invalidateQueries({ queryKey: ["/api/businesses/host-clients"] });
      queryClient.invalidateQueries({ queryKey: ["/api/businesses"] });
    }

    // Strip empty-string keys so the server's Zod coercions don't see them
    // as intentional values (matches the manual-edit pattern in the wizard).
    // Also strip fields that don't apply to the chosen branches — an earlier
    // draft turn may have set a client-billing or timesheet field before the
    // user flipped isForClient / requiresTimesheet, and sending stale values
    // would confuse the Edit view.
    const isInternal = effectiveDraft.isForClient === false;
    const timesheetOff =
      effectiveDraft.requiresTimesheet === false ||
      (effectiveDraft.requiresTimesheet !== true &&
        effectiveDraft.rateType !== "hourly" &&
        effectiveDraft.rateType !== "daily");
    const CLIENT_ONLY_FIELDS = new Set([
      "customerBusinessId",
      "clientName",
      "clientContactName",
      "clientContactEmail",
      "clientAddress",
      "clientCity",
      "clientCountry",
      "clientContactPhone",
      "clientBillingType",
      "customerBillingRate",
      "customerBillingRateType",
      "customerCurrency",
      "fixedBillingAmount",
      "fixedBillingFrequency",
      "invoicingFrequency",
      "invoiceCustomer",
      "paymentTerms",
    ]);
    const TIMESHEET_ONLY_FIELDS = new Set([
      "timesheetFrequency",
      "payFrequency",
      "timesheetCalculationMethod",
      "timesheetApproverRole",
      "paymentScheduleType",
      "paymentDay",
      "paymentDaysAfterPeriod",
      "paymentHolidayRule",
    ]);
    const contractPayload: Record<string, any> = {};
    for (const [k, v] of Object.entries(effectiveDraft)) {
      if (v === "") continue;
      if (isInternal && CLIENT_ONLY_FIELDS.has(k)) continue;
      if (timesheetOff && TIMESHEET_ONLY_FIELDS.has(k)) continue;
      contractPayload[k] = v;
    }
    // Field-name parity with the wizard: the DB column is `jobDescription`,
    // but the AI drafts under `roleDescription`. The wizard maps at submit
    // (contract-wizard-modal.tsx:695); mirror that here so the description
    // actually persists to contracts.jobDescription AND flows into the
    // server's role_titles.description on upsert.
    if (hasValue(contractPayload.roleDescription) && !hasValue(contractPayload.jobDescription)) {
      contractPayload.jobDescription = contractPayload.roleDescription;
    }
    delete contractPayload.roleDescription;
    // Pay frequency defaults to the timesheet frequency, as in the wizard.
    if (!timesheetOff && !hasValue(contractPayload.payFrequency) && hasValue(contractPayload.timesheetFrequency)) {
      contractPayload.payFrequency = contractPayload.timesheetFrequency;
    }
    // paymentTerms is a varchar column — Zod validates z.string(). The AI
    // sometimes returns a JSON number (7 instead of "7") which slips past
    // the sanitizer's typeof-string enum check. Coerce here so Create
    // Contract stops 400ing on that specific mismatch.
    if (typeof contractPayload.paymentTerms === "number") {
      contractPayload.paymentTerms = String(contractPayload.paymentTerms);
    }
    // timesheetCalculationMethod is also a varchar column. For monthly
    // frequency the AI is prone to emitting the day-of-month as a JSON
    // number (e.g. 15) instead of a string ("15"). Mirror the server's
    // NUMERIC_STRING_COLUMNS coercion here so a stale draft or an
    // inline-editor number never reaches the POST.
    if (typeof contractPayload.timesheetCalculationMethod === "number") {
      contractPayload.timesheetCalculationMethod = String(contractPayload.timesheetCalculationMethod);
    }
    // CTC mirror: for annual contracts the wizard's Edit view reads
    // `contracts.totalPackageValue` directly; if the AI skipped the mirror
    // rule in the primer, the CTC input renders empty on Edit even though
    // Pay Mode is Annual. Belt-and-braces backfill from `rate` so a stale
    // draft (pre-server-fix) still saves a usable CTC value.
    if (
      contractPayload.rateType === "annual" &&
      hasValue(contractPayload.rate) &&
      !hasValue(contractPayload.totalPackageValue)
    ) {
      contractPayload.totalPackageValue = contractPayload.rate;
    }
    // Force billingMode="direct" for internal contracts (wizard does this
    // silently). Overrides anything a stale draft may have left behind.
    if (isInternal) {
      contractPayload.billingMode = "direct";
    } else if (effectiveDraft.isForClient === true && !contractPayload.invoicingFrequency) {
      // Wizard has no UI for invoicingFrequency; default silently to monthly
      // so the invoice-generation flow has a stable cadence.
      contractPayload.invoicingFrequency = "monthly";
    }
    // SDP billing terms acceptance rides the POST body when the mode needs it.
    if (acceptance && requiresBillingTerms(contractPayload.billingMode, effectiveDraft.isForClient === true)) {
      contractPayload.billingTermsAcceptance = acceptance;
    }
    return { contractPayload, effectiveDraft };
  }

  // Resolve the business the preview endpoint needs. Prefers the admin's
  // picked business, falls back to the auth user's business, then to the
  // worker's businessId. Returns null only if nothing is available.
  async function resolveBusinessIdForRender(
    contractPayload: Record<string, any>,
  ): Promise<string | null> {
    if (contractPayload.selectedBusinessId) return contractPayload.selectedBusinessId;
    if (contractPayload.businessId) return contractPayload.businessId;
    const userBiz = (user as any)?.business?.id;
    if (userBiz) return userBiz;
    if (contractPayload.workerId) {
      try {
        const resp = await apiRequest("GET", `/api/workers/${contractPayload.workerId}`);
        const worker = await resp.json();
        return worker?.businessId || null;
      } catch {
        return null;
      }
    }
    return null;
  }

  // Build the request body the /api/contracts/universal/preview endpoint
  // expects. Matches the wizard's shape at contract-wizard-modal.tsx:486-500.
  function buildPreviewRequest(
    contractPayload: Record<string, any>,
    businessId: string,
    contractId?: string,
  ) {
    const contractData: Record<string, any> = {
      agreementDate: new Date().toLocaleDateString(),
      serviceDescription: contractPayload.jobDescription || "",
      startDate: contractPayload.startDate || "",
      endDate: contractPayload.endDate || "",
      rateAmount: contractPayload.rate || "",
      rateCurrency: contractPayload.currency || "USD",
      rateType: contractPayload.rateType || "hourly",
      noticePeriodDays: contractPayload.noticePeriodDays || "30",
    };
    if (contractId) contractData.contractId = contractId;
    return {
      templateId: contractPayload.templateId,
      businessId,
      workerId: contractPayload.workerId,
      contractData,
    };
  }

  // Shared broad-invalidate for both create paths. Contract create can mint
  // a new role_titles row (customRoleTitle upsert) and a new host client
  // (host-client create-then-attach). The wizard's Edit view reads
  // /api/role-titles, /api/businesses, /api/businesses/host-clients, and
  // /api/contract-templates/... to populate its dropdowns; awaiting the
  // invalidation keeps the parent page's active queries fresh.
  async function invalidateContractQueries() {
    const RELATED_PREFIXES = [
      "/api/contracts",
      "/api/role-titles",
      "/api/businesses",
      "/api/workers",
      "/api/contract-templates",
      "/api/timesheets",
    ];
    await queryClient.invalidateQueries({
      predicate: (q) =>
        typeof q.queryKey[0] === "string" &&
        RELATED_PREFIXES.some((p) => (q.queryKey[0] as string).startsWith(p)),
    });
  }

  const createContractMutation = useMutation({
    mutationFn: async (vars?: { billingTermsAcceptance?: BillingTermsAcceptanceInput }) => {
      const { contractPayload } = await buildContractPayload(vars?.billingTermsAcceptance);
      const resp = await apiRequest("POST", "/api/contracts", contractPayload);
      const created = await resp.json();
      // If the user pre-rendered the document via Generate, attach it to the
      // freshly-created contract row. Best-effort — a PUT failure doesn't
      // undo the create, it just leaves the document field empty (same as
      // the fast-path result). The `documentContent` state holds the most
      // recent Generate output for this session.
      if (created?.id && documentContent) {
        try {
          await apiRequest("PUT", `/api/contracts/${created.id}`, {
            contractDocument: documentContent,
          });
        } catch (attachErr) {
          console.error("Failed to attach generated document to contract:", attachErr);
        }
      }
      return created;
    },
    onSuccess: async () => {
      const withDoc = !!documentContent;
      const saved = withDoc
        ? "The AI-drafted contract and its rendered document have been saved."
        : "The AI-drafted contract has been saved.";
      const login = hostClientLoginOutcome.current;
      toast({
        title: withDoc ? "Contract created with document" : "Contract created",
        description: login ? `${saved} ${login.message}` : saved,
        variant: login?.failed ? "destructive" : undefined,
      });
      await invalidateContractQueries();
      onOpenChange(false);
    },
    onError: (err: any) => {
      const msg = err?.message || "Unknown error";
      // Missing business profile details: nothing in the draft can fix this,
      // so show the server's sentence and keep it out of the chat.
      if (typeof msg === "string" && msg.includes("BUSINESS_PROFILE_INCOMPLETE")) {
        toast({ title: "Couldn't create contract", description: extractApiErrorMessage(err, msg), variant: "destructive" });
        return;
      }
      // Billing terms missing, outdated or not published: nothing in the draft
      // fixes it either. Clear the stale acceptance and re-open the dialog.
      if (typeof msg === "string" && msg.includes("BILLING_TERMS_")) {
        setBillingTermsAcceptance(null);
        queryClient.invalidateQueries({ queryKey: [BILLING_TERMS_CURRENT_KEY] });
        if (!msg.includes("BILLING_TERMS_NOT_PUBLISHED")) setBillingTermsDialogOpen(true);
        toast({
          title: msg.includes("BILLING_TERMS_OUTDATED") ? "Billing terms updated" : "Billing terms required",
          description: extractApiErrorMessage(err, msg),
          variant: "destructive",
        });
        return;
      }
      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          content: `The server rejected the draft: ${msg}\n\nCan you help me correct the missing or invalid fields?`,
        },
      ]);
      toast({ title: "Couldn't create contract", description: msg, variant: "destructive" });
    },
  });

  // Mirror of the wizard's Generate Contract flow (contract-wizard-modal.tsx:
  // 452-513): POST /api/contracts → render the document via the preview
  // endpoint → PUT the rendered content onto contracts.contractDocument.
  // Document-generation failures are logged but don't fail the create — the
  // row is still saved, just without a document (same as Create Contract).
  // Generate Document = render-only. Calls the preview endpoint to produce
  // the fully-merged contract text and opens the document modal. NO write
  // to the DB — Create is the only path that persists a contract row. If
  // Create is clicked after Generate, the rendered content is auto-attached
  // to the new contract via a PUT (see createContractMutation above).
  const generateContractMutation = useMutation({
    mutationFn: async () => {
      const { contractPayload } = await buildContractPayload();
      if (!contractPayload.templateId) {
        throw new Error("A contract template is required to generate the document.");
      }
      if (!contractPayload.workerId) {
        throw new Error("A worker is required to generate the document.");
      }
      const businessId = await resolveBusinessIdForRender(contractPayload);
      if (!businessId) {
        throw new Error("Could not determine the business for the document render.");
      }
      const resp = await apiRequest(
        "POST",
        "/api/contracts/universal/preview",
        buildPreviewRequest(contractPayload, businessId),
      );
      const data = await resp.json();
      return { renderedContent: data?.content ?? "", contractPayload };
    },
    onSuccess: ({ contractPayload, renderedContent }) => {
      setDocumentContent(renderedContent);
      setDocumentSummary(buildDocumentSummary(contractPayload));
      setDocumentOpen(true);
      if (!renderedContent) {
        toast({
          title: "Document rendered empty",
          description: "The template returned no content — check that all variables have values.",
          variant: "destructive",
        });
      }
    },
    onError: (err: any) => {
      const msg = err?.message || "Unknown error";
      toast({ title: "Couldn't generate document", description: msg, variant: "destructive" });
    },
  });

  function buildDocumentSummary(contractPayload: Record<string, any>): ContractDocumentSummary {
    const country = countries?.find?.((c: any) => c.id === contractPayload.countryId);
    const template = contractTemplates?.find?.((t: any) => t.id === contractPayload.templateId);
    const role = roleTitles?.find?.((r: any) => r.id === contractPayload.roleTitleId);
    const currency = contractPayload.currency || "USD";
    let rate = "";
    if (contractPayload.rateType === "annual") {
      const amount = contractPayload.totalPackageValue || contractPayload.rate;
      if (amount) rate = `${currency} ${amount} per year`;
    } else if (contractPayload.rate) {
      rate = `${currency} ${contractPayload.rate} / ${contractPayload.rateType || "unit"}`;
    }
    const period = contractPayload.startDate
      ? `${contractPayload.startDate}${contractPayload.endDate ? ` to ${contractPayload.endDate}` : " – Ongoing"}`
      : undefined;
    return {
      workerName: resolvedRefs.workerId || undefined,
      roleTitle: contractPayload.customRoleTitle || role?.title || undefined,
      countryName: country?.name || undefined,
      employmentType: contractPayload.employmentType
        ? humanizeEnum(String(contractPayload.employmentType))
        : undefined,
      rate: rate || undefined,
      period,
      templateName: template?.name || undefined,
    };
  }

  // Turn a single field into a display row for the structured preview modal.
  // Returns null for fields that don't apply (e.g. an unset annual CTC on an
  // hourly contract) so they can be filtered out of the section list.
  function fieldRow(key: string): PreviewRow | null {
    const rawValue = draft[key];
    let value: string | null = null;
    if (hasValue(rawValue)) {
      if (key === "roleDescription" || key === "clientAddress") {
        value = String(rawValue);
      } else {
        const resolved = resolveLabel(key, rawValue);
        value = resolved && resolved.length > 0 ? resolved : displayValue(rawValue);
      }
    }
    const label = FIELD_LABEL[key] ?? key;
    // Long-form fields render across the full row.
    const wide = key === "roleDescription" || key === "clientAddress";
    return { label, value, wide };
  }

  function buildPreviewSections(): PreviewSection[] {
    return STEP_DEFS.map((def) => {
      const skipped = stepIsSkipped(def.step, draft);
      if (skipped) {
        return {
          step: def.step,
          title: def.title,
          skipped: true,
          emptyMessage:
            def.step === 2
              ? "This is an internal contract — no customer details required."
              : def.step === 3
                ? "This is an internal contract — billing setup is handled directly."
                : "Not applicable for this contract.",
          rows: [],
        } as PreviewSection;
      }
      const keys = def.displayFields(draft, activeRole);
      const rows = keys
        .map((k) => fieldRow(k))
        .filter((r): r is PreviewRow => r !== null);
      return {
        step: def.step,
        title: def.title,
        skipped: false,
        rows,
      } as PreviewSection;
    });
  }

  function handlePreview() {
    setPreviewSections(buildPreviewSections());
    const worker = resolvedRefs.workerId;
    const country = countries?.find?.((c: any) => c.id === draft.countryId)?.name;
    const parts = [worker, country].filter(Boolean);
    setPreviewHeaderSubtitle(
      parts.length ? `Draft for ${parts.join(" · ")}` : "Review every step before you create the contract.",
    );
    setPreviewOpen(true);
  }

  const serverGateReady = nextSteps.required.length === 0 && nextSteps.conditional.length === 0;
  // The server's checklist is authoritative — gate on it, but only after
  // it has actually spoken. Otherwise a fresh modal (empty nextSteps → looks
  // "ready") would let the user click Create with no draft.
  const anyActionPending =
    createContractMutation.isPending || generateContractMutation.isPending;
  // All three action buttons enable on the same server-checklist signal
  // once no other action is in flight. Generate is safe to re-run (no DB
  // write); Create is the only path that persists a contract row.
  const canCreate = hasServerResponded && serverGateReady && !anyActionPending;
  // Preview may be opened freely at any time — it's a local render with no
  // side effects, and works even on a partial draft.
  const canPreview = hasServerResponded && !anyActionPending;

  const handleSend = () => {
    const text = input.trim();
    if (!text || sendMutation.isPending) return;

    // Flush staged mentions into committed state. Order matters:
    //   business (&) first — its "switching business" clears may drop worker /
    //   client fields; running it before the @ / # stages means a fresh @ or #
    //   picked in this same turn still lands. Within a single flush, the last
    //   pick per symbol wins (we replace stages on re-pick).
    const stageOrder: Array<"business" | "worker" | "hostClient"> = [
      "business",
      "worker",
      "hostClient",
    ];
    let acc = {
      draft,
      refs: resolvedRefs,
      pins: userEditedFieldPaths,
      aiFilled: aiFilledFields,
      checklist: nextSteps,
    };
    let hadStages = false;
    for (const key of stageOrder) {
      const stage = stagedMentions[key];
      if (!stage) continue;
      hadStages = true;
      acc = applyMentionStage(acc, stage);
    }
    if (hadStages) {
      setDraft(acc.draft);
      setResolvedRefs(acc.refs);
      setUserEditedFieldPaths(acc.pins);
      setAiFilledFields(acc.aiFilled);
      setNextSteps(acc.checklist);
      setStagedMentions({ worker: null, hostClient: null, business: null });
    }

    const userTurn: ChatMessage = { role: "user", content: text };
    const historySnapshot = [...messages, userTurn];
    setMessages(historySnapshot);
    setInput("");
    requestAnimationFrame(() => textareaRef.current?.focus());
    // Send with the merged view; React setters above have not yet flushed,
    // so passing `acc.draft` / `acc.pins` explicitly avoids stale closure reads.
    sendMutation.mutate({
      historySnapshot,
      currentDraft: acc.draft,
      editedPaths: Array.from(acc.pins),
    });
  };

  const detectMention = (value: string, cursor: number) => {
    if (mention) {
      // Backspaced past trigger → close.
      if (cursor <= mention.triggerIndex) {
        setMention(null);
        return;
      }
      // Trigger char removed by user → close.
      const triggerChar = value[mention.triggerIndex];
      if (triggerChar !== "@" && triggerChar !== "#" && triggerChar !== "&") {
        setMention(null);
        return;
      }
      const query = value.slice(mention.triggerIndex + 1, cursor);
      // Whitespace terminates the mention (user typed a space to move on).
      if (/\s/.test(query)) {
        setMention(null);
        return;
      }
      setMention({ ...mention, query });
      return;
    }
    // No active mention — check for a fresh @/#/& at cursor-1 at a word boundary.
    // `&` is admin-only; for non-admins it falls through as literal text so
    // "R&D" in a role name doesn't hijack the composer.
    if (cursor === 0) return;
    const char = value[cursor - 1];
    if (char !== "@" && char !== "#" && !(char === "&" && isAdmin)) return;
    const prev = cursor - 2 >= 0 ? value[cursor - 2] : null;
    if (prev !== null && !/\s/.test(prev)) return;
    const type: "worker" | "hostClient" | "business" =
      char === "@" ? "worker" : char === "#" ? "hostClient" : "business";
    setMention({
      type,
      triggerIndex: cursor - 1,
      query: "",
    });
  };

  const pickMentionWorker = (worker: any) => {
    const fullName = `${worker?.firstName ?? ""} ${worker?.lastName ?? ""}`.trim();
    if (!mention || !fullName) {
      setMention(null);
      return;
    }
    const before = input.slice(0, mention.triggerIndex);
    const after = input.slice(mention.triggerIndex + 1 + mention.query.length);
    const insert = `@${fullName} `;
    const caretPos = before.length + insert.length;
    setInput(before + insert + after);
    // Stage the pick. It only takes effect on the next Send — until then the
    // committed draft (what Preview and the AI both see) still holds the
    // previous worker. Re-picking @ replaces this stage.
    setStagedMentions((s) => ({
      ...s,
      worker: {
        merge: { workerId: worker.id },
        refsMerge: { workerId: fullName },
        addToPins: ["workerId"],
        removeFromAiFilled: ["workerId"],
        removeFromNextSteps: ["workerId"],
      },
    }));
    setMention(null);
    requestAnimationFrame(() => {
      const el = textareaRef.current;
      if (!el) return;
      el.focus();
      el.setSelectionRange(caretPos, caretPos);
    });
  };

  const pickMentionHostClient = (client: any) => {
    const name = client?.name ?? "";
    if (!mention || !name) {
      setMention(null);
      return;
    }
    const before = input.slice(0, mention.triggerIndex);
    const after = input.slice(mention.triggerIndex + 1 + mention.query.length);
    const insert = `#${name} `;
    const caretPos = before.length + insert.length;
    setInput(before + insert + after);
    // Stage the host-client pick. Committed on Send. Mirrors the host-client's
    // snapshot fields into the draft (clientName / clientContactEmail /
    // clientAddress are snapshot columns the wizard reads directly).
    const addToPins = ["customerBusinessId", "isForClient"];
    if (client?.name) addToPins.push("clientName");
    if (client?.contactEmail) addToPins.push("clientContactEmail");
    if (client?.address) addToPins.push("clientAddress");
    if (client?.contactName) addToPins.push("clientContactName");
    setStagedMentions((s) => ({
      ...s,
      hostClient: {
        merge: {
          customerBusinessId: client.id,
          isForClient: true,
          clientName: client.name ?? "",
          ...(client.contactEmail ? { clientContactEmail: client.contactEmail } : {}),
          ...(client.address ? { clientAddress: client.address } : {}),
          ...(client.contactName ? { clientContactName: client.contactName } : {}),
        },
        refsMerge: { customerBusinessId: name },
        addToPins,
        removeFromAiFilled: ["customerBusinessId", "isForClient"],
        removeFromNextSteps: ["customerBusinessId", "isForClient"],
      },
    }));
    setMention(null);
    requestAnimationFrame(() => {
      const el = textareaRef.current;
      if (!el) return;
      el.focus();
      el.setSelectionRange(caretPos, caretPos);
    });
  };

  // Admin-only: pick a business via the `&` mention. Sets the two control
  // fields the server contract requires (selectedBusinessId + onBehalf) and
  // clears any worker/host-client from a previous business so a stale pick
  // from one tenant can't leak into another.
  //
  // Like the other pickers, this now stages the effect until the next Send.
  // The "switching business" decision is evaluated against the COMMITTED
  // `draft.selectedBusinessId` at pick time — because between picks the
  // committed draft doesn't change, so re-picking `&` recomputes correctly.
  const pickMentionBusiness = (biz: any) => {
    const name = biz?.name ?? "";
    if (!mention || !name) {
      setMention(null);
      return;
    }
    const before = input.slice(0, mention.triggerIndex);
    const after = input.slice(mention.triggerIndex + 1 + mention.query.length);
    const insert = `&${name} `;
    const caretPos = before.length + insert.length;
    setInput(before + insert + after);

    // Warn at pick time rather than after a whole draft: the server refuses
    // Create Contract for a business whose profile details are missing.
    const missingDetails = getMissingBusinessDetails(biz);
    if (missingDetails.length > 0) {
      toast({
        title: "Business profile incomplete",
        description: `${name} has not completed its business profile (missing: ${describeMissingBusinessDetails(missingDetails, biz?.registrationCountryId)}). A contract cannot be created until these details are saved (by the business on its profile page, or by an SDP admin on the Businesses page).`,
        variant: "destructive",
      });
    }

    const switchingBusiness =
      typeof draft.selectedBusinessId === "string" &&
      draft.selectedBusinessId !== biz.id;

    const tenantScopedFields = [
      "workerId",
      "customerBusinessId",
      "clientName",
      "clientContactName",
      "clientContactEmail",
      "clientAddress",
    ];

    setStagedMentions((s) => ({
      ...s,
      business: {
        merge: { selectedBusinessId: biz.id, onBehalf: true },
        clearFromDraft: switchingBusiness ? tenantScopedFields : undefined,
        refsMerge: { selectedBusinessId: name },
        clearFromRefs: switchingBusiness ? ["workerId", "customerBusinessId"] : undefined,
        addToPins: ["selectedBusinessId", "onBehalf"],
        removeFromPins: switchingBusiness ? tenantScopedFields : undefined,
        removeFromAiFilled: switchingBusiness
          ? ["selectedBusinessId", "workerId", "customerBusinessId"]
          : ["selectedBusinessId"],
        removeFromNextSteps: ["selectedBusinessId"],
      },
    }));
    setMention(null);
    requestAnimationFrame(() => {
      const el = textareaRef.current;
      if (!el) return;
      el.focus();
      el.setSelectionRange(caretPos, caretPos);
    });
  };

  // Fallback for when the # popover has no matches — offer to create a new
  // host client from the typed query. Pre-populates the draft with
  // isForClient=true + clientName, jumps to Step 2 so the user can inline-fill
  // contactEmail + address, and the existing Create Contract handler will
  // POST /api/businesses/host-clients before /api/contracts.
  const pickMentionCreateNewHostClient = (name: string) => {
    if (!mention || !name.trim()) {
      setMention(null);
      return;
    }
    const clientName = name.trim();
    const before = input.slice(0, mention.triggerIndex);
    const after = input.slice(mention.triggerIndex + 1 + mention.query.length);
    const insert = `#${clientName} `;
    const caretPos = before.length + insert.length;
    setInput(before + insert + after);
    setDraft((d) => ({ ...d, isForClient: true, clientName }));
    setResolvedRefs((r) => ({ ...r, clientName }));
    setNextSteps((prev) => ({
      required: prev.required.filter((k) => k !== "isForClient"),
      conditional: prev.conditional.filter((k) => k !== "isForClient"),
      optionalRecommended: prev.optionalRecommended.filter((k) => k !== "isForClient"),
    }));
    setAiFilledFields((prev) => {
      const next = new Set(prev);
      next.delete("isForClient");
      next.delete("clientName");
      return next;
    });
    setUserEditedFieldPaths((prev) => {
      const next = new Set(prev);
      next.add("isForClient");
      next.add("clientName");
      return next;
    });
    setMention(null);
    setActiveStep(2);
    setManuallyNavigated(true);
    requestAnimationFrame(() => {
      const el = textareaRef.current;
      if (!el) return;
      el.focus();
      el.setSelectionRange(caretPos, caretPos);
    });
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    // Mention popover intercepts Enter and Escape so the user doesn't
    // accidentally send while picking.
    if (mention) {
      if (e.key === "Escape") {
        e.preventDefault();
        setMention(null);
        return;
      }
      if (e.key === "Enter") {
        e.preventDefault();
        return;
      }
    }
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      if (!sendMutation.isPending) handleSend();
    }
  };

  const beginEdit = (key: string) => {
    setEditingField(key);
    setEditValue(draft[key] ?? (FIELD_EDITOR[key]?.type === "checkbox" ? false : ""));
  };

  const cancelEdit = () => {
    setEditingField(null);
    setEditValue(undefined);
  };

  const commitField = (key: string, value: any, extra?: Record<string, any>) => {
    setDraft((prev) => ({ ...prev, [key]: value, ...(extra ?? {}) }));
    setNextSteps((prev) => ({
      required: prev.required.filter((k) => k !== key),
      conditional: prev.conditional.filter((k) => k !== key),
      optionalRecommended: prev.optionalRecommended.filter((k) => k !== key),
    }));
    setAiFilledFields((prev) => {
      const next = new Set(prev);
      next.delete(key);
      return next;
    });
    setUserEditedFieldPaths((prev) => {
      const next = new Set(prev);
      next.add(key);
      if (extra) {
        for (const k of Object.keys(extra)) next.add(k);
      }
      return next;
    });
    setEditingField(null);
    setEditValue(undefined);
  };

  const resolveLabel = (key: string, value: any): string => {
    if (value === undefined || value === null || value === "") return "";
    switch (key) {
      case "countryId": {
        const c = countries.find((x: any) => x.id === value);
        return c ? c.name || c.code || String(value) : String(value);
      }
      case "selectedBusinessId":
      case "customerBusinessId":
      case "thirdPartyBusinessId": {
        const b = businesses.find((x: any) => x.id === value);
        return b?.name ?? resolvedRefs[key] ?? String(value);
      }
      case "workerId":
        return resolvedRefs.workerId ?? String(value);
      case "templateId": {
        const t = contractTemplates.find((x: any) => x.id === value);
        return t?.name ?? resolvedRefs.templateId ?? String(value);
      }
      case "roleTitleId": {
        const r = roleTitles.find((x: any) => x.id === value);
        return r?.title ?? resolvedRefs.roleTitleId ?? String(value);
      }
      case "employmentType":
      case "rateType":
      case "rateStructure":
      case "billingMode":
      case "clientBillingType":
      case "customerBillingRateType":
      case "fixedBillingFrequency":
      case "timesheetFrequency":
      case "payFrequency":
      case "paymentScheduleType":
      case "timesheetApproverRole":
      case "paymentDay":
        return typeof value === "string" ? humanizeEnum(value) : displayValue(value);
      default:
        return displayValue(value);
    }
  };

  const renderEditor = (key: string) => {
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
  };

  const isEditable = (key: string) => key in FIELD_EDITOR;

  // Create: when the draft uses a mode where SDP is the billing entity, offer the
  // billing terms first (accept, or skip and accept later from the contract), then create.
  const termsNeededForCreate = requiresBillingTerms(draft.billingMode, draft.isForClient === true);
  const handleCreateClick = () => {
    if (termsNeededForCreate && !billingTermsAcceptance) {
      setBillingTermsDialogOpen(true);
      return;
    }
    createContractMutation.mutate({});
  };

  // Shown while a new host client is pending, on step 2 and under its summary once the
  // chat has moved on, so the choice stays reachable until Create Contract.
  const renderHostClientLoginCheckbox = () => (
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

            {/* Composer */}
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
          </div>

          {/* Draft preview pane */}
          <div className="md:col-span-2 flex flex-col min-h-0 bg-muted/30">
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
                              {renderEditor(k)}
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
                      {renderHostClientLoginCheckbox()}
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
                          {renderHostClientLoginCheckbox()}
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
                              {renderEditor(key)}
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
