/** State, calls and saves of the AI contract chat, shared by its panes. */
import { useState, useRef, useEffect } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useAuthenticatedLayout } from "@/contexts/AuthenticatedLayoutContext";
import { BILLING_TERMS_CURRENT_KEY } from "@/features/contracts/components/billing-terms-dialog";
import { type ContractDocumentSummary } from "@/features/contracts/components/contract-document-modal";
import {
  type PreviewSection,
  type PreviewRow,
} from "@/features/contracts/components/contract-preview-modal";
import {
  type ChatMessage,
  type PendingQuestion,
  type ChecklistState,
  type MentionStage,
  type ChatResponse,
  applyMentionStage,
  type AiContractChatModalProps,
} from "@/features/contracts/lib/aiContractChat";
import {
  type StepNumber,
  isStepComplete,
  nextStep,
  hasValue,
  humanizeEnum,
  displayValue,
  FIELD_LABEL,
  STEP_DEFS,
  stepIsSkipped,
  FIELD_EDITOR,
} from "@/features/contracts/lib/aiContractChatFields";
import { describeHostClientLogin } from "@/features/contracts/lib/hostClientLogin";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/hooks/useAuth";
import { apiRequest, extractApiErrorMessage, queryClient } from "@/lib/queryClient";
import { type BillingTermsAcceptanceInput, requiresBillingTerms } from "@shared/billingTerms";
import { getMissingBusinessDetails, describeMissingBusinessDetails } from "@shared/businessProfile";

export function useAiContractChat({ open, onOpenChange }: AiContractChatModalProps) {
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

  return {
    countries,
    activeRole,
    user,
    isAdmin,
    messages,
    draft,
    setDraft,
    aiFilledFields,
    pending,
    nextSteps,
    hasServerResponded,
    input,
    setInput,
    activeStep,
    setActiveStep,
    setManuallyNavigated,
    mention,
    setMention,
    editingField,
    setEditingField,
    editValue,
    setEditValue,
    resolvedRefs,
    setResolvedRefs,
    setBillingTermsAcceptance,
    billingTermsDialogOpen,
    setBillingTermsDialogOpen,
    sendHostClientLogin,
    setSendHostClientLogin,
    stagedMentions,
    previewOpen,
    setPreviewOpen,
    previewSections,
    previewHeaderSubtitle,
    documentOpen,
    setDocumentOpen,
    documentContent,
    documentSummary,
    scrollRef,
    textareaRef,
    businesses,
    roleTitles,
    templatesEnabled,
    contractTemplates,
    workerMentionQuery,
    hostClientList,
    sendMutation,
    createContractMutation,
    generateContractMutation,
    handlePreview,
    serverGateReady,
    canCreate,
    canPreview,
    handleSend,
    detectMention,
    pickMentionWorker,
    pickMentionHostClient,
    pickMentionBusiness,
    pickMentionCreateNewHostClient,
    handleKeyDown,
    beginEdit,
    cancelEdit,
    commitField,
    resolveLabel,
    isEditable,
    handleCreateClick,
  };
}

export type AiContractChatState = ReturnType<typeof useAiContractChat>;
