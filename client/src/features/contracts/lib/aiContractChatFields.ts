/** The draft's fields: labels, steps, editors and how values are shown. */
import { type ChecklistState } from "@/features/contracts/lib/aiContractChat";

// Human labels for every wizard-tracked field the AI can fill. Used both by
// the draft preview and the "Still needed" checklist. Labels match the manual
// wizard's UI verbatim (contract-wizard-modal.tsx) so the chat question
// vocabulary matches what the user sees in the draft preview and on Edit.
export const FIELD_LABEL: Record<string, string> = {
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

export const labelOf = (key: string) => FIELD_LABEL[key] ?? key;

// Optional inline descriptions rendered under a field's label in the draft
// preview, for fields whose meaning isn't self-evident from the label alone.
export const FIELD_DESCRIPTION: Record<string, string> = {
  isForClient: "Worker provides services for one of your customers",
};

export const descriptionOf = (key: string): string | undefined => FIELD_DESCRIPTION[key];

// Four steps mirroring the manual wizard's data-entry steps. The AI is told
// about these via the primer's STEPPED CONVERSATION block and per-turn
// "currentStep" annotation, so its questions bias toward the current step.
// Extraction remains unbounded — later-step values land in the draft and
// stay hidden until we advance to that step.
export type StepNumber = 1 | 2 | 3 | 4;

export type StepDef = {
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

export const STEP_DEFS: StepDef[] = [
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
export const stepIsSkipped = (step: StepNumber, draft: Record<string, any>): boolean =>
  (step === 2 || step === 3) && draft.isForClient === false;

// Step completeness — a step is complete when (a) every draft-required field
// for that step is filled AND (b) no server-side checklist entry overlaps
// with the step's field set. AND-ing both signals keeps the stepper honest
// on a fresh modal (server checklist is [], but draft is empty too).
export function isStepComplete(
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
export function nextStep(current: StepNumber, draft: Record<string, any>): StepNumber {
  let n = (current + 1) as number;
  while (n <= 4 && stepIsSkipped(n as StepNumber, draft)) n += 1;
  return (n > 4 ? 4 : n) as StepNumber;
}

export type EditorType =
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

export const FIELD_EDITOR: Record<string, { type: EditorType; options?: string[] }> = {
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
    // Wizard's engagementType list (shared/engagementTypes.ts). "employee"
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
    // (contract-wizard/TimesheetRequirementsCard.tsx). Not a day-of-month number.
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

export function hasValue(v: unknown): boolean {
  if (v === undefined || v === null) return false;
  if (typeof v === "string") return v.trim().length > 0;
  if (Array.isArray(v)) return v.length > 0;
  return true;
}

export function displayValue(v: any): string {
  if (v === true) return "Yes";
  if (v === false) return "No";
  if (v === null || v === undefined || v === "") return "";
  return String(v);
}

export function humanizeEnum(v: string): string {
  return v
    .split("_")
    .map((w) => (w ? w.charAt(0).toUpperCase() + w.slice(1) : w))
    .join(" ");
}

export const CUSTOM_ROLE_SENTINEL = "__custom_role__";

// Compact stepper pill labels — the full wizard titles are too long to fit
// four pills across the preview pane at md widths and get truncated to
// "Worker &…" / "Custome…". Use one-word labels on the pill and keep the
// full title in the section header + pill tooltip.
export const STEP_PILL_LABEL: Record<StepNumber, string> = {
  1: "Worker",
  2: "Client",
  3: "Billing",
  4: "Contract",
};
