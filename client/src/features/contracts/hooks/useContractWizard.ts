/** State, checks and saves of the contract wizard, shared by its steps. Kept in one hook: the effects depend on each other's order. */
import { useState, useMemo, useEffect, useRef } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useLocation } from "wouter";
import { type AuAwardDetailsResponse } from "@/features/awards/components/AuAwardSelectorSection";
import { type WizardNrcCheckResult } from "@/features/awards/components/NegotiatedRateWizardDialog";
import { BILLING_TERMS_CURRENT_KEY } from "@/features/contracts/components/billing-terms-dialog";
import { QUOTE_WORKER_ID, type ContractWizardModalProps } from "@/features/contracts/lib/contractWizard";
import { getInitialFormData } from "@/features/contracts/lib/contractWizardForm";
import { describeHostClientLogin } from "@/features/contracts/lib/hostClientLogin";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/hooks/useAuth";
import { apiRequest, queryClient, extractApiErrorMessage } from "@/lib/queryClient";
import { isAuEmployeeContract, DEFAULT_NRC_MULTIPLIERS } from "@shared/auRateCalculation";
import {
  type BillingTermsAcceptanceInput,
  type RenderedBillingTerms,
  requiresBillingTerms,
  type BillingTermsAcceptanceView,
} from "@shared/billingTerms";
import { getMissingBusinessDetails, describeMissingBusinessDetails } from "@shared/businessProfile";
import { calculateFirstTimesheetStartDate } from "@shared/contractHelpers";
import { getEngagementTypes } from "@shared/engagementTypes";

export function useContractWizard({ open, onOpenChange, workers: workersProp, countries, editMode = false, existingContract = null, preselectedWorkerId, prefill = null, onCreated }: ContractWizardModalProps) {
  const [step, setStep] = useState(1);
  const [workerSearch, setWorkerSearch] = useState('');
  const [workerViewMode, setWorkerViewMode] = useState<'list' | 'card'>('list');
  const [showPeriodPreview, setShowPeriodPreview] = useState(false);
  const [showMultipleRates, setShowMultipleRates] = useState(false);
  const [projectRateLines, setProjectRateLines] = useState<any[]>([]);
  const [auClientRateUpliftEnabled, setAuClientRateUpliftEnabled] = useState(false);
  const [auClientBaseRate, setAuClientBaseRate] = useState('');
  const [showPurchaseOrders, setShowPurchaseOrders] = useState(false);
  const [purchaseOrderLines, setPurchaseOrderLines] = useState<any[]>([]);
  const [tierDiscountLines, setTierDiscountLines] = useState<any[]>([]);
  // Guards the edit-mode "always send tierDiscounts" payload rule against the
  // async hydration fetch racing a fast Save (which would wipe existing tiers).
  const [tierDiscountsHydrated, setTierDiscountsHydrated] = useState(false);
  const { user } = useAuth();
  const [, navigate] = useLocation();

  // Check if user is SDP Internal for on-behalf functionality
  const isSDPInternal = (user as any)?.userType === 'sdp_internal';

  // Fetch host clients for customer work selection
  const { data: hostClients = [], isLoading: hostClientsLoading, refetch: refetchHostClients } = useQuery<any[]>({
    queryKey: ['/api/businesses/host-clients'],
    enabled: open,
  });

  // Fetch all businesses (for SDP users who need to see registered businesses too)
  const { data: businesses = [], isLoading: businessesLoading } = useQuery<any[]>({
    queryKey: ['/api/businesses'],
    enabled: open,
  });

  // Build customer business options for the dropdown
  const customerBusinessOptions = useMemo(() => {
    if (isSDPInternal) {
      const registered = (businesses || [])
        .filter((b: any) => b.isRegistered !== false)
        .map((b: any) => ({
          ...b,
          label: b.name,
          isHostClient: false,
          group: 'Registered Businesses',
        }));
      const unregistered = (businesses || [])
        .filter((b: any) => b.isRegistered === false)
        .map((b: any) => ({
          ...b,
          label: `${b.name} (Host Client)`,
          isHostClient: true,
          group: 'Host Clients',
        }));
      return [...unregistered, ...registered];
    }
    return (hostClients || []).map((b: any) => ({
      ...b,
      label: b.name,
      isHostClient: true,
      group: 'Host Clients',
    }));
  }, [businesses, hostClients, isSDPInternal]);

  // State for creating new host client inline
  const [showCreateHostClient, setShowCreateHostClient] = useState(false);
  const [newHostClientName, setNewHostClientName] = useState('');
  const [newHostClientEmail, setNewHostClientEmail] = useState('');
  const [newHostClientContact, setNewHostClientContact] = useState('');
  const [newHostClientAddress, setNewHostClientAddress] = useState('');
  // Off by default: a login is created and emailed only when this is ticked.
  const [newHostClientSendLogin, setNewHostClientSendLogin] = useState(false);

  const createHostClientMutation = useMutation({
    mutationFn: async (data: { name: string; contactEmail?: string; contactName?: string; address?: string; parentBusinessId?: string; sendLogin: boolean }) => {
      const response = await apiRequest("POST", "/api/businesses/host-clients", data);
      return await response.json();
    },
    onSuccess: (newClient: any, variables) => {
      const login = describeHostClientLogin(variables.sendLogin, newClient);
      toast({
        title: "Host Client Created",
        description: `${newClient.name} has been added as a host client. ${login.message}`,
        variant: login.failed ? "destructive" : undefined,
      });
      queryClient.invalidateQueries({ queryKey: ['/api/businesses/host-clients'] });
      queryClient.invalidateQueries({ queryKey: ['/api/businesses'] });
      setFormData({
        ...formData,
        customerBusinessId: newClient.id,
        clientName: newClient.name,
        clientContactEmail: newClient.contactEmail || '',
        clientAddress: newClient.address || '',
      });
      setShowCreateHostClient(false);
      setNewHostClientName('');
      setNewHostClientEmail('');
      setNewHostClientContact('');
      setNewHostClientAddress('');
      setNewHostClientSendLogin(false);
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message || "Failed to create host client",
        variant: "destructive",
      });
    },
  });
  
  const [formData, setFormData] = useState(() => getInitialFormData({ editMode, existingContract, prefill, preselectedWorkerId, isSDPInternal }));
  const [auAwardDetails, setAuAwardDetails] = useState<AuAwardDetailsResponse | null>(null);
  const [auMultiBaseInput, setAuMultiBaseInput] = useState("");
  const [wizardNrcOpen, setWizardNrcOpen] = useState(false);
  const [wizardNrcCheck, setWizardNrcCheck] = useState<WizardNrcCheckResult | null>(null);

  // Award linkage is behind `AU_AWARDS_ENABLED`; off = the wizard behaves as it did before.
  const auAwardsEnabled = (user as any)?.featureFlags?.auAwardsEnabled === true;
  const isAuEmployee = auAwardsEnabled && isAuEmployeeContract(formData.countryId, formData.employmentType);
  const isSdpAdmin =
    (user as any)?.sdpRole === "sdp_super_admin" || (user as any)?.sdpRole === "sdp_admin";

  // Pull active statutory retirement/super rate from unified Cost Settings for the contract country
  const { data: countryCostsData } = useQuery<{ items: any[] }>({
    queryKey: ["/api/country-costs", formData.countryId],
    queryFn: async () =>
      (await apiRequest("GET", `/api/country-costs/${encodeURIComponent(formData.countryId)}`)).json(),
    enabled: Boolean(formData.countryId),
    staleTime: 60_000,
  });

  const statutoryRetirementInfo = useMemo(() => {
    const items = countryCostsData?.items ?? [];
    const match = items.find(
      (i: any) =>
        i.isActive !== false &&
        i.rateType === "percent" &&
        /super|pension|kiwisaver|cpf|epf|retirement|social_security/i.test(
          `${i.itemKey || ""} ${i.label || ""}`,
        ),
    );
    if (match && Number.isFinite(Number(match.rateValue))) {
      return {
        label: String(match.label || "Statutory Super / Pension"),
        pct: Number(match.rateValue),
      };
    }
    if (String(formData.countryId || "").toLowerCase() === "au") {
      return { label: "Superannuation Guarantee", pct: 12 };
    }
    return { label: "Statutory Retirement / Pension", pct: 0 };
  }, [countryCostsData?.items, formData.countryId]);

  // Auto-fill source for AU Work State / Territory:
  // - Internal work: employing business address (if AU-based)
  // - Host client work: host client address/city (if AU-based)
  const auAutoStateSource = useMemo(() => {
    if (!isAuEmployee) return "";
    if (formData.isForClient) {
      const hostBiz = (hostClients as any[]).find(
        (b: any) => b.id === formData.customerBusinessId,
      );
      const isClientAu =
        /^(au|australia)$/i.test(String(formData.clientCountry || "").trim()) ||
        String(hostBiz?.registrationCountryId || "").toLowerCase() === "au";
      if (!isClientAu) return "";
      return [hostBiz?.address, formData.clientAddress, formData.clientCity]
        .filter(Boolean)
        .join(" ");
    }
    const employingBiz = (businesses as any[]).find(
      (b: any) => b.id === (formData.selectedBusinessId || (user as any)?.business?.id),
    ) || (user as any)?.business;
    const isBizAu =
      String(employingBiz?.registrationCountryId || "").toLowerCase() === "au";
    if (!isBizAu) return "";
    return String(employingBiz?.address || "");
  }, [
    isAuEmployee,
    formData.isForClient,
    formData.customerBusinessId,
    formData.clientCountry,
    formData.clientAddress,
    formData.clientCity,
    formData.selectedBusinessId,
    hostClients,
    businesses,
    user,
  ]);

  // Convert quote to contract with the quote's employee: the existing worker
  // they already are (same id or email, among the workers this business may
  // use), else a placeholder row that becomes a worker on submit.
  const quoteWorker = !editMode ? prefill?.quoteWorker ?? null : null;
  const quoteWorkerMatch = useMemo(() => {
    if (!quoteWorker) return null;
    const email = quoteWorker.email.trim().toLowerCase();
    const scoped = isSDPInternal && formData.onBehalf && formData.selectedBusinessId;
    return workersProp.find((w: any) =>
      (!scoped || w.businessId === formData.selectedBusinessId || w.business?.isSdpOwned === true)
      && ((quoteWorker.workerId && w.id === quoteWorker.workerId) || (w.email || '').toLowerCase() === email),
    ) ?? null;
  }, [quoteWorker, workersProp, isSDPInternal, formData.onBehalf, formData.selectedBusinessId]);
  const workers = useMemo(() => {
    if (!quoteWorker || quoteWorkerMatch) return workersProp;
    const placeholder = {
      id: QUOTE_WORKER_ID,
      isQuoteWorker: true,
      firstName: quoteWorker.firstName,
      lastName: quoteWorker.lastName,
      email: quoteWorker.email,
      workerType: quoteWorker.workerType,
      businessId: isSDPInternal && formData.onBehalf ? formData.selectedBusinessId || undefined : undefined,
      country: countries.find((c: any) => c.id === prefill?.formData?.countryId),
    };
    return [placeholder, ...workersProp];
  }, [quoteWorker, quoteWorkerMatch, workersProp, isSDPInternal, formData.onBehalf, formData.selectedBusinessId, countries, prefill]);
  // The placeholder is preselected; swap it for the real worker once the list shows one.
  useEffect(() => {
    if (quoteWorkerMatch && formData.workerId === QUOTE_WORKER_ID) {
      setFormData(prev => ({ ...prev, workerId: quoteWorkerMatch.id }));
    }
  }, [quoteWorkerMatch, formData.workerId]);
  // Login email outcome for the success toast (TOAST_LIMIT is 1).
  const workerLoginEmailSentRef = useRef<boolean | null>(null);

  // Billing-rate inputs show for rate-based customer work, and for internal work
  // that SDP sets up on behalf of a business (the rate SDP charges that business).
  // The internal-work rate is saved for reference only: invoices are not generated
  // for isForClient=false contracts.
  const isInternalOnBehalf = isSDPInternal && formData.onBehalf && !formData.isForClient;
  const isRateBasedClientBilling = formData.isForClient && (formData.clientBillingType || 'rate_based') === 'rate_based';
  const showBillingRate = isRateBasedClientBilling || isInternalOnBehalf;
  const billedParty = isInternalOnBehalf ? 'Business' : 'Client';

  // SDP on behalf: no new contract for a customer business whose profile
  // details (address, country, registration number) are missing. The server
  // refuses it too (409 BUSINESS_PROFILE_INCOMPLETE). The business fills them
  // in on its profile page, or an SDP admin on the Businesses page. Editing an
  // existing contract is not blocked.
  const onBehalfBusiness = isSDPInternal && formData.onBehalf && !editMode
    ? (businesses || []).find((b: any) => b.id === formData.selectedBusinessId)
    : undefined;
  const onBehalfMissingDetails = getMissingBusinessDetails(onBehalfBusiness);
  const onBehalfProfileError = onBehalfMissingDetails.length > 0
    ? `${onBehalfBusiness.name} has not completed its business profile (missing: ${describeMissingBusinessDetails(onBehalfMissingDetails, onBehalfBusiness.registrationCountryId)}). A contract cannot be created until these details are saved (by the business on its profile page, or by an SDP admin on the Businesses page).`
    : null;

  // SDP billing terms: Billing Agent / Auto Invoice on customer work needs the
  // business's acceptance on every contract. Kept outside formData so it does not
  // ride `...formData` into the payload by accident; attached explicitly on submit.
  const [billingTermsAcceptance, setBillingTermsAcceptance] = useState<BillingTermsAcceptanceInput | null>(null);
  const [billingTermsVersion, setBillingTermsVersion] = useState<RenderedBillingTerms | null>(null);
  const [billingTermsDialogOpen, setBillingTermsDialogOpen] = useState(false);
  const [billingTermsViewOpen, setBillingTermsViewOpen] = useState(false);
  // "Skip for now": the contract saves without an acceptance and shows a pending
  // reminder until it is accepted later (edit wizard or contract details).
  const [billingTermsSkipped, setBillingTermsSkipped] = useState(false);
  // Customer Invoicing gate on the final step: the user answered "Yes" to "Should
  // SDP Global Pay act as billing agent?" but may not have picked a flow yet.
  // Kept outside formData so it never rides the payload.
  const [sdpBillingAgentOptIn, setSdpBillingAgentOptIn] = useState(false);
  const termsRequired = requiresBillingTerms(formData.billingMode, formData.isForClient);
  // Who accepts is decided by the caller's role (edit mode sets onBehalf for every contract).
  const termsMode: 'in_app' | 'sdp_offline' = isSDPInternal ? 'sdp_offline' : 'in_app';
  const termsBusinessId: string | undefined = isSDPInternal
    ? (formData.selectedBusinessId || existingContract?.businessId || workers.find((w: any) => w.id === formData.workerId)?.businessId || undefined)
    : undefined;
  const termsBusinessName: string | undefined = isSDPInternal
    ? (businesses || []).find((b: any) => b.id === termsBusinessId)?.name
    : (user as any)?.business?.name;

  // Business as employer (SaaS): when the contract's business has an approved
  // entity in the chosen Work Location's country, step 4's "SDP Entity" card
  // becomes "Employing entity": SDP or the business. Business users get their own
  // business's entities; SDP those of the business the contract is for.
  const entitiesBusinessId: string | undefined = isSDPInternal ? termsBusinessId : undefined;
  const { data: usableEntities = [] } = useQuery<Array<{ id: string; legalName: string; countryId: string }>>({
    queryKey: ['/api/business-entities/usable', entitiesBusinessId ?? 'me'],
    queryFn: async () => {
      const qs = entitiesBusinessId ? `?businessId=${encodeURIComponent(entitiesBusinessId)}` : '';
      const res = await apiRequest('GET', `/api/business-entities/usable${qs}`);
      return res.json();
    },
    enabled: open && (isSDPInternal ? !!entitiesBusinessId : (user as any)?.userType === 'business_user'),
    retry: false,
  });
  const keepsExistingEntity = editMode && !!formData.businessEntityId
    && formData.businessEntityId === (existingContract as any)?.businessEntityId;
  const countryEntity = usableEntities.find((e) => e.countryId === formData.countryId)
    ?? (keepsExistingEntity && formData.countryId === existingContract?.countryId
      ? { id: formData.businessEntityId, legalName: (existingContract as any)?.employer?.name || 'Your entity', countryId: formData.countryId }
      : undefined);
  const isOwnEntity = formData.employerType === 'business_entity';
  // A stale own-entity choice (country or business changed) falls back to SDP.
  useEffect(() => {
    if (formData.employerType !== 'business_entity') return;
    if (countryEntity && countryEntity.id === formData.businessEntityId) return;
    if (keepsExistingEntity && formData.countryId === existingContract?.countryId) return;
    setFormData((f: any) => ({ ...f, employerType: 'sdp', businessEntityId: '' }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [formData.countryId, formData.employerType, formData.businessEntityId, countryEntity?.id]);
  const { data: existingTermsData } = useQuery<{ acceptance: BillingTermsAcceptanceView | null }>({
    queryKey: [`/api/contracts/${existingContract?.id}/billing-terms-acceptance`],
    enabled: open && editMode && !!existingContract?.id,
  });
  const existingTermsAcceptance = existingTermsData?.acceptance ?? null;
  // Asked whenever the resulting contract needs the terms and none is on file
  // (create, a move into a triggering mode, or an earlier skip).
  const termsNeededNow = termsRequired && !existingTermsAcceptance;
  const termsSatisfied = !termsNeededNow || !!billingTermsAcceptance || billingTermsSkipped;
  // "Yes" when the user opted in, or when one of the two SDP flows is already the
  // contract's mode (termsRequired), so an edit shows the saved choice. "Yes"
  // needs a flow before the contract can be submitted.
  const sdpBillingAgentYes = formData.isForClient && (sdpBillingAgentOptIn || termsRequired);
  const invoicingChoiceComplete = !sdpBillingAgentYes || termsRequired;
  const finalStepBlockedReason = !invoicingChoiceComplete
    ? 'Choose a billing agent flow, or select No'
    : !termsSatisfied
      ? 'Accept or skip the SDP billing terms first'
      : undefined;
  // SDP, non-compliant contractors and third-party workers get Step 5 (contract
  // generation); everyone else submits from Step 4. The terms card sits on the
  // step that holds the submit button.
  const shouldGoToStep5 = isSDPInternal ||
    (formData.employmentType === 'contractor' && !formData.contractorCompliance) ||
    formData.employmentType === 'third_party_worker';
  const isFinalStep = step === 5 || (step === 4 && !shouldGoToStep5);

  // Refs to track previous country and employment type for template clearing logic
  const prevCountryRef = useRef(formData.countryId);
  const prevEmploymentTypeRef = useRef(formData.employmentType);

  // Update form data when edit mode changes
  useEffect(() => {
    const newData = getInitialFormData({ editMode, existingContract, prefill, preselectedWorkerId, isSDPInternal });
    setFormData(newData);
    // Sync refs so the template-clearing effect doesn't treat this as a country/type change
    prevCountryRef.current = newData.countryId;
    prevEmploymentTypeRef.current = newData.employmentType;
    // Reset rate lines; they'll be hydrated from the server below when editing a multiple-rate contract
    setProjectRateLines([]);
    // Same for tier discounts — hydrated below when editing a client-work contract
    setTierDiscountLines([]);
    setTierDiscountsHydrated(false);
    setBillingTermsAcceptance(null);
    setBillingTermsVersion(null);
    setBillingTermsSkipped(false);
    setSdpBillingAgentOptIn(false);
    // Keyed on the quote id, never the prefill object: a parent re-render must not wipe the user's edits.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editMode, existingContract, prefill?.sourceQuoteId]);

  // Sync preselectedWorkerId into form whenever it is provided (the modal may already be mounted
  // when the parent sets preselectedWorkerId, so useState's lazy initializer won't capture it)
  useEffect(() => {
    if (preselectedWorkerId && !editMode) {
      setFormData(prev => ({ ...prev, workerId: preselectedWorkerId }));
    }
  }, [preselectedWorkerId, editMode]);

  // Load existing project rate lines when editing a contract with multiple rate structure
  useEffect(() => {
    if (!editMode || !existingContract?.id || existingContract?.rateStructure !== 'multiple') return;
    let cancelled = false;
    (async () => {
      try {
        const res = await apiRequest('GET', `/api/contracts/${existingContract.id}/rate-lines`);
        const lines = await res.json();
        if (!cancelled && Array.isArray(lines)) {
          setProjectRateLines(
            lines.map((l: any) => ({
              id: l.id,
              projectName: l.projectName || '',
              projectCode: l.projectCode || '',
              rateType: l.rateType || existingContract.rateType || 'hourly',
              rate: l.rate != null ? String(l.rate) : '',
              clientRate: l.clientRate != null ? String(l.clientRate) : '',
              currency: l.currency || existingContract.currency || 'AUD',
              isDefault: !!l.isDefault,
              notes: l.notes || '',
            }))
          );
        }
      } catch (e) {
        console.error('Failed to load existing rate lines:', e);
      }
    })();
    return () => { cancelled = true; };
  }, [editMode, existingContract]);

  // Load existing tier discounts when editing a client-work contract
  useEffect(() => {
    if (!editMode || !existingContract?.id || !existingContract?.isForClient) return;
    let cancelled = false;
    (async () => {
      try {
        const res = await apiRequest('GET', `/api/contracts/${existingContract.id}/tier-discounts`);
        const rows = await res.json();
        if (!cancelled && Array.isArray(rows)) {
          setTierDiscountLines(rows.map((r: any) => ({
            monthsAfterStart: r.monthsAfterStart != null ? String(r.monthsAfterStart) : '',
            discountPercent: r.discountPercent != null ? String(parseFloat(r.discountPercent)) : '',
            existing: true,
          })));
          // Only flag hydrated on success — on a failed fetch the payload
          // omits tierDiscounts so existing tiers can never be wiped.
          setTierDiscountsHydrated(true);
        }
      } catch (e) {
        console.error('Failed to load existing tier discounts:', e);
      }
    })();
    return () => { cancelled = true; };
  }, [editMode, existingContract]);

  // Reset template selection when country or employment type actually changes
  useEffect(() => {
    const countryChanged = formData.countryId !== prevCountryRef.current;
    const employmentTypeChanged = formData.employmentType !== prevEmploymentTypeRef.current;
    
    if ((countryChanged || employmentTypeChanged) && formData.templateId) {
      setFormData(prev => ({ ...prev, templateId: '' }));
    }
    
    prevCountryRef.current = formData.countryId;
    prevEmploymentTypeRef.current = formData.employmentType;
  }, [formData.countryId, formData.employmentType, formData.templateId]);

  // Auto-set semi-monthly calculation method to 1st_15th
  useEffect(() => {
    if (formData.timesheetFrequency === 'semi_monthly' && formData.timesheetCalculationMethod !== '1st_15th') {
      setFormData(prev => ({ ...prev, timesheetCalculationMethod: '1st_15th' }));
    }
  }, [formData.timesheetFrequency]);

  // Derive a worker's invitation/onboarding state from the canonical fields.
  // Mirrors the four-state badge used on the workforce page (Active / Accepted /
  // Invited / Pending). Pending workers (saved without invitation) are still
  // selectable here — they'll receive the signing email when the contract is
  // sent for signing, which doubles as their first contact with the system.
  const workerInviteState = (worker: any): 'active' | 'accepted' | 'invited' | 'pending' => {
    if (worker?.onboardingCompleted) return 'active';
    if (worker?.userId) return 'accepted';
    if (worker?.invitationSent) return 'invited';
    return 'pending';
  };

  // Filter and search workers
  const filteredWorkers = useMemo(() => {
    let filtered = workers.filter((worker: any) => worker.id && worker.id.trim() !== '');

    // Filter by business if SDP user is creating on behalf. Also include
    // SDP-direct workers so the admin can share an SDP employee into the
    // selected customer business via this on-behalf contract.
    if (isSDPInternal && formData.onBehalf && formData.selectedBusinessId) {
      filtered = filtered.filter((worker: any) =>
        worker.businessId === formData.selectedBusinessId
        || worker.business?.isSdpOwned === true
        || worker.isQuoteWorker === true
      );
    }
    
    // Filter by search term
    if (workerSearch.trim()) {
      const searchLower = workerSearch.toLowerCase();
      filtered = filtered.filter((worker: any) => 
        worker.firstName?.toLowerCase().includes(searchLower) ||
        worker.lastName?.toLowerCase().includes(searchLower) ||
        worker.email?.toLowerCase().includes(searchLower) ||
        worker.country?.name?.toLowerCase().includes(searchLower)
      );
    }
    
    return filtered;
  }, [workers, formData.onBehalf, formData.selectedBusinessId, workerSearch, isSDPInternal]);

  // Sort countries alphabetically
  const sortedCountries = useMemo(() => {
    return [...countries]
      .filter((country: any) => country.id && country.id.trim() !== '')
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [countries]);

  // Track the selected worker's type to avoid unnecessary resets
  const selectedWorkerType = useMemo(() => {
    if (!formData.workerId) return null;
    return workers.find(w => w.id === formData.workerId)?.workerType || null;
  }, [formData.workerId, workers]);

  // Reset employment type if it's no longer valid for the selected worker
  useEffect(() => {
    if (!formData.workerId || !selectedWorkerType) return;

    if (selectedWorkerType === 'third_party_worker') {
      if (formData.employmentType !== 'third_party_worker') {
        setFormData(prev => ({ ...prev, employmentType: 'third_party_worker' }));
      }
    } else if (selectedWorkerType === 'contractor') {
      const contractorTypes = ['contractor', 'gig_worker'];
      if (!contractorTypes.includes(formData.employmentType)) {
        setFormData(prev => ({ ...prev, employmentType: 'contractor' }));
      }
    } else if (selectedWorkerType === 'employee') {
      const employeeTypes = ['permanent', 'fixed_term', 'casual', 'zero_hours', 'at_will', 'on_call', 'seasonal', 'part_time'];
      if (!employeeTypes.includes(formData.employmentType)) {
        setFormData(prev => ({ ...prev, employmentType: 'permanent' }));
      }
    }
  }, [formData.workerId, selectedWorkerType]); // eslint-disable-line react-hooks/exhaustive-deps

  // Auto-populate thirdPartyBusinessId from the selected worker (depends only on workerId, not full formData)
  const selectedWorkerForVendor = useMemo(() =>
    workers.find(w => w.id === formData.workerId),
    [formData.workerId, workers]
  );
  useEffect(() => {
    if (selectedWorkerForVendor && selectedWorkerForVendor.workerType === 'third_party_worker' && selectedWorkerForVendor.thirdPartyBusinessId) {
      setFormData(prev => {
        if (prev.thirdPartyBusinessId === selectedWorkerForVendor.thirdPartyBusinessId) return prev;
        return { ...prev, thirdPartyBusinessId: selectedWorkerForVendor.thirdPartyBusinessId };
      });
    } else if (selectedWorkerForVendor && selectedWorkerForVendor.workerType !== 'third_party_worker') {
      setFormData(prev => {
        if (prev.thirdPartyBusinessId === '') return prev;
        return { ...prev, thirdPartyBusinessId: '' };
      });
    }
  }, [selectedWorkerForVendor]);

  // Reset step when modal opens
  useEffect(() => {
    if (open && !editMode) {
      setStep(1);
    }
  }, [open, editMode]);

  const { toast } = useToast();

  // Opt-out flag: undefined (stale cache / older server) counts as enabled.
  const aiRoleSuggestEnabled = (user as any)?.featureFlags?.aiRoleSuggestEnabled !== false;

  // AI suggestion for custom-role descriptions ("+ Add Custom Role" on Step 4).
  const suggestRoleDescriptionMutation = useMutation({
    mutationFn: async (roleTitle: string) => {
      const res = await apiRequest("POST", "/api/ai/suggest-role-description", { roleTitle });
      return (await res.json()) as { description: string };
    },
    onSuccess: (data) => {
      setFormData((prev: any) => ({ ...prev, roleDescription: data.description }));
    },
    onError: (err: any) => {
      toast({
        title: "Couldn't suggest a description",
        description: extractApiErrorMessage(err, "Please try again."),
        variant: "destructive",
      });
    },
  });

  const { data: roleTitles = [] } = useQuery<any[]>({
    queryKey: ["/api/role-titles"],
  });

  // Fetch filtered contract templates based on selected country and employment type
  const { data: contractTemplates = [], isLoading: templatesLoading } = useQuery<any[]>({
    queryKey: [`/api/contract-templates/country/${formData.countryId}?employmentType=${formData.employmentType}`],
    enabled: !!formData.countryId && !!formData.employmentType,
  });

  // Contract preview mutation
  const previewContractMutation = useMutation({
    mutationFn: async (data: any) => {
      const response = await apiRequest('POST', '/api/contracts/universal/preview', data);
      return response.json();
    },
    onError: (error) => {
      toast({
        title: "Preview Error",
        description: "Failed to generate contract preview. Please try again.",
        variant: "destructive",
      });
    },
  });

  const createContractMutation = useMutation({
    mutationFn: async (data: any) => {
      let contractId: string;
      if (editMode && existingContract) {
        const resp = await apiRequest('PUT', `/api/contracts/${existingContract.id}`, data);
        contractId = existingContract.id;
      } else {
        workerLoginEmailSentRef.current = null;
        if (data.workerId === QUOTE_WORKER_ID && prefill) {
          // The quote's employee becomes a worker now (reused on a retry), then the contract is created for them.
          const wResp = await apiRequest('POST', `/api/quotes/${prefill.sourceQuoteId}/worker`, {
            businessId: data.onBehalf ? data.selectedBusinessId || null : null,
          });
          const { worker: quoteWorkerRow } = await wResp.json();
          data = { ...data, workerId: quoteWorkerRow.id };
          if (!data.businessId && quoteWorkerRow.businessId) data.businessId = quoteWorkerRow.businessId;
          setFormData(prev => ({ ...prev, workerId: quoteWorkerRow.id }));
          queryClient.invalidateQueries({ predicate: (q) => typeof q.queryKey[0] === 'string' && q.queryKey[0].startsWith('/api/workers') });
        }
        const resp = await apiRequest('POST', '/api/contracts', data);
        const created = await resp.json();
        contractId = created?.id;
        if (typeof created?.workerLoginEmailSent === 'boolean') workerLoginEmailSentRef.current = created.workerLoginEmailSent;
      }
      // Save project rate lines if any (multiple rate structure)
      if (contractId && formData.rateStructure === 'multiple' && projectRateLines.length > 0) {
        const validLines = projectRateLines.filter((l: any) => l.projectName && l.rate && l.rateType);
        if (validLines.length > 0) {
          await apiRequest('POST', `/api/contracts/${contractId}/rate-lines/replace`, { lines: validLines });
        }
      }
      // Save pre-engagement Negotiated Rate check snapshot if completed in Step 4
      if (contractId && isAuEmployee && formData.auRateMode === 'negotiated_flat_rate' && wizardNrcCheck) {
        try {
          await apiRequest('PUT', `/api/contracts/${contractId}/negotiated-rate-assessment`, {
            payCycle: wizardNrcCheck.payCycle,
            enteredFlatRate: wizardNrcCheck.enteredFlatRate,
            rateStatutoryBasis: wizardNrcCheck.rateStatutoryBasis,
            statutoryRatePct: wizardNrcCheck.statutoryRatePct,
            awardBaseHourlyRate: wizardNrcCheck.awardBaseHourlyRate,
            casualLoadingPct: wizardNrcCheck.casualLoadingPct,
            allowancePerHour: 0,
            workState: formData.auWorkState || null,
            coveredEntitlements: formData.auCoveredEntitlements || [],
            clauseReferences: '',
            ordinaryDailyLimit: wizardNrcCheck.ordinaryDailyLimit,
            otFirstHours: wizardNrcCheck.otFirstHours,
            multipliers: DEFAULT_NRC_MULTIPLIERS,
            shiftStartAfternoon: 12,
            shiftStartNight: 18,
            includeShiftPremium: false,
            rosterShifts: wizardNrcCheck.shifts,
          });
        } catch (nrcErr) {
          console.error('Failed to persist Step 4 negotiated rate check snapshot:', nrcErr);
        }
      }
      // Save purchase orders if any
      if (contractId && showPurchaseOrders && purchaseOrderLines.length > 0) {
        const validPOs = purchaseOrderLines.filter((p: any) => p.poNumber && p.projectName && p.authorisedValue);
        for (const po of validPOs) {
          await apiRequest('POST', '/api/purchase-orders', { ...po, contractId });
        }
      }
      console.log('Contract data from frontend:', data);
      // Generate contract document from template and save it to the contract
      const savedSigningMode = data.signingMode || formData.signingMode;
      if (contractId && savedSigningMode !== 'acknowledgment' && (data.templateId || formData.templateId) && (data.workerId || formData.workerId)) {
        try {
          const wId = data.workerId || formData.workerId;
          const tId = data.templateId || formData.templateId;
          const selectedWorker = workers.find((w: any) => w.id === wId);
          // In edit mode the employer is the contract's business (a shared SDP worker's
          // home business is the SDP-owned row, which would render the wrong employer).
          const businessId = (editMode && existingContract?.businessId) || data.selectedBusinessId || data.businessId || selectedWorker?.businessId;
          if (businessId) {
            const genResp = await apiRequest('POST', '/api/contracts/universal/preview', {
              templateId: tId,
              businessId,
              workerId: wId,
              contractData: {
                contractId,
                agreementDate: new Date().toLocaleDateString(),
                serviceDescription: data.roleDescription || data.jobDescription || formData.roleDescription || '',
                startDate: data.startDate || formData.startDate || '',
                endDate: data.endDate || formData.endDate || '',
                rateAmount: data.rate || formData.rate || '',
                rateCurrency: data.currency || formData.currency || 'USD',
                rateType: data.rateType || formData.rateType || 'hourly',
                noticePeriodDays: data.noticePeriodDays || formData.noticePeriodDays || '30',
              },
            });
            const genResult = await genResp.json();
            if (genResult.content) {
              await apiRequest('PUT', `/api/contracts/${contractId}`, {
                contractDocument: genResult.content,
              });
            }
          }
        } catch (docError) {
          console.error('Failed to generate contract document:', docError);
          // Don't fail contract creation if document generation fails
        }
      }
      return contractId;
    },
    onSuccess: (contractId) => {
      // Predicate-based invalidation so every variant of the contracts queryKey
      // refetches — `/api/contracts`, `/api/contracts/list`, `/api/contracts/:id/change-log`, etc.
      // A plain `queryKey: ['/api/contracts']` would miss `/api/contracts/list` since
      // React Query compares the first array element by string equality.
      queryClient.invalidateQueries({
        predicate: (q) => {
          const first = q.queryKey[0];
          return typeof first === 'string' && first.startsWith('/api/contracts');
        },
      });
      queryClient.invalidateQueries({ queryKey: ['/api/purchase-orders'] });
      // Invalidate role titles to show newly created custom role titles immediately
      queryClient.invalidateQueries({ queryKey: ['/api/role-titles'] });
      queryClient.invalidateQueries({ predicate: (q) => typeof q.queryKey[0] === 'string' && q.queryKey[0].startsWith('/api/workers') });
      const loginEmailSent = workerLoginEmailSentRef.current;
      workerLoginEmailSentRef.current = null;
      onOpenChange(false);
      setStep(1);
      setFormData(getInitialFormData({ editMode, existingContract, prefill, preselectedWorkerId, isSDPInternal }));
      setProjectRateLines([]);
      setPurchaseOrderLines([]);
      setTierDiscountLines([]);
      setTierDiscountsHydrated(false);
      setShowMultipleRates(false);
      setShowPurchaseOrders(false);
      setBillingTermsAcceptance(null);
      setBillingTermsVersion(null);
      setBillingTermsSkipped(false);
      setSdpBillingAgentOptIn(false);
      toast({
        title: loginEmailSent === false ? "Contract created, login email not sent" : "Success",
        description: editMode
          ? "Contract updated successfully."
          : loginEmailSent === true
            ? "Contract created. The worker was emailed their login details."
            : loginEmailSent === false
              ? "The worker's login was created but the email could not be sent. Check the email settings, then reset their password from the login page."
              : "Contract created successfully.",
        ...(loginEmailSent === false ? { variant: "destructive" as const } : {}),
      });
      if (!editMode && contractId) onCreated?.(contractId);
    },
    onError: (error) => {
      let errorMessage = editMode ? "Failed to update contract. Please try again." : "Failed to create contract. Please try again.";
      let errorCode: string | undefined;
      
      try {
        const errorText = error.message || '';
        const jsonStart = errorText.indexOf('{');
        if (jsonStart !== -1) {
          const parsed = JSON.parse(errorText.substring(jsonStart));
          if (parsed.details) {
            errorMessage = parsed.details;
          } else if (parsed.message) {
            errorMessage = parsed.message;
          }
          errorCode = parsed.code;
        }
      } catch (e) {
        // Use default message if parsing fails
      }

      // Billing terms were updated, invalid or not published: clear the stale
      // acceptance, stay on the final step and (when possible) re-open the dialog.
      if (errorCode === 'BILLING_TERMS_OUTDATED' || errorCode === 'BILLING_TERMS_REQUIRED' || errorCode === 'BILLING_TERMS_NOT_PUBLISHED' || errorCode === 'BILLING_TERMS_INVALID') {
        setBillingTermsAcceptance(null);
        setBillingTermsVersion(null);
        setBillingTermsSkipped(false);
        queryClient.invalidateQueries({ queryKey: [BILLING_TERMS_CURRENT_KEY] });
        if (errorCode !== 'BILLING_TERMS_NOT_PUBLISHED') setBillingTermsDialogOpen(true);
        toast({
          title: errorCode === 'BILLING_TERMS_OUTDATED' ? "Billing terms updated" : "Billing terms required",
          description: errorCode === 'BILLING_TERMS_OUTDATED'
            ? "The billing terms were updated. Please review and accept the new version."
            : errorMessage,
          variant: "destructive",
        });
        return;
      }
      
      toast({
        title: "Error",
        description: errorMessage,
        variant: "destructive",
      });
    },
  });

  // Tier-discount date helpers — same native setMonth semantics as the server,
  // so the preview and the enforcement agree (incl. month-end overflow).
  const tierEffectiveDate = (months: string | number): Date | null => {
    if (!formData.startDate) return null;
    const m = Number(months);
    if (!Number.isInteger(m) || m < 1) return null;
    const d = new Date(formData.startDate);
    if (isNaN(d.getTime())) return null;
    d.setMonth(d.getMonth() + m);
    return d;
  };
  const isTierPast = (months: string | number): boolean => {
    const d = tierEffectiveDate(months);
    return !!d && d <= new Date();
  };

  // Per-step validation — returns first missing field error, or null if valid
  const validateStep4 = (): string | null => {
    if (!formData.roleTitleId && !formData.customRoleTitle) {
      return "Please select a role title or enter a custom one.";
    }
    if (formData.roleTitleId === 'custom' && !formData.customRoleTitle?.trim()) {
      return "Please enter the custom role title.";
    }
    if (!formData.roleDescription || formData.roleDescription.trim() === '') {
      return "Please provide a role description.";
    }
    if (formData.signingMode !== 'acknowledgment' && !formData.templateId) {
      return "Please select a contract template, or choose 'Signed outside the platform'.";
    }
    if (!formData.startDate) {
      return "Please select a start date.";
    }
    if (['casual', 'fixed_term'].includes(formData.employmentType) && !formData.endDate) {
      return "End date is required for this engagement type.";
    }
    // Rate validation depends on rate structure
    if (formData.rateStructure === 'multiple') {
      const hasValidLine = projectRateLines.some((l: any) =>
        l && l.projectName?.trim() && l.rate && !isNaN(parseFloat(l.rate)) && parseFloat(l.rate) > 0
      );
      if (!hasValidLine) {
        return "Please add at least one project rate line with a name and rate.";
      }
    } else {
      if (!formData.rate || isNaN(parseFloat(formData.rate)) || parseFloat(formData.rate) <= 0) {
        return "Please enter a valid rate.";
      }
    }
    if (isSDPInternal && formData.onBehalf && !formData.selectedBusinessId) {
      return "Please select a business when creating contracts on behalf.";
    }
    if (formData.isForClient && tierDiscountLines.length > 0) {
      const seenMonths = new Set<number>();
      for (const t of tierDiscountLines) {
        const months = Number(t.monthsAfterStart);
        const pct = Number(t.discountPercent);
        if (!Number.isInteger(months) || months < 1) {
          return "Each tier discount needs a whole number of months (1 or more).";
        }
        if (!Number.isFinite(pct) || pct <= 0 || pct > 100) {
          return "Each tier discount percent must be greater than 0 and at most 100.";
        }
        if (seenMonths.has(months)) {
          return "Tier discounts must each use a different number of months.";
        }
        seenMonths.add(months);
      }
    }
    return null;
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    if (step < 4) return; // Only handle submission on final steps

    if (!formData.workerId || !formData.countryId) {
      toast({
        title: "Error",
        description: "Please select a worker and country on Step 1.",
        variant: "destructive",
      });
      return;
    }

    const step4Error = validateStep4();
    if (step4Error) {
      toast({
        title: "Error",
        description: step4Error,
        variant: "destructive",
      });
      return;
    }

    // Validate on-behalf requirements for SDP internal users
    if (isSDPInternal && formData.onBehalf && !formData.selectedBusinessId) {
      toast({
        title: "Error",
        description: "Please select a business when creating contracts on behalf.",
        variant: "destructive",
      });
      return;
    }

    if (onBehalfProfileError) {
      toast({
        title: "Business profile incomplete",
        description: onBehalfProfileError,
        variant: "destructive",
      });
      return;
    }

    // Check if should go to Step 5 (contract generation) or submit directly
    if (shouldGoToStep5 && step === 4) {
      setStep(5); // Go to contract generation step
      return;
    }

    // Final step: "Yes" on the billing agent question needs one of the two flows.
    if (!invoicingChoiceComplete) {
      toast({
        title: "Customer invoicing",
        description: "Choose a billing agent flow, or select No to invoice separately.",
        variant: "destructive",
      });
      return;
    }

    // Final step: the billing terms must be accepted or explicitly skipped.
    if (!termsSatisfied) {
      toast({
        title: "Billing terms",
        description: isSDPInternal
          ? "Record the business's acceptance of SDP's billing terms, or skip for now."
          : "Please read and accept SDP's billing terms, or skip for now.",
        variant: "destructive",
      });
      setBillingTermsDialogOpen(true);
      return;
    }

    // Calculate firstTimesheetStartDate using the alignment helper
    let firstTimesheetStartDate: string | undefined = undefined;
    if (formData.requiresTimesheet && formData.startDate && formData.timesheetFrequency) {
      const calculatedDate = calculateFirstTimesheetStartDate(
        new Date(formData.startDate),
        formData.timesheetFrequency as any,
        formData.timesheetCalculationMethod
      );
      firstTimesheetStartDate = calculatedDate.toISOString().split('T')[0]; // Format as YYYY-MM-DD
    }

    // For multiple rate structure, backend still requires a top-level rate — use the default/first line's rate
    const primaryRateLine = formData.rateStructure === 'multiple'
      ? (projectRateLines.find((l: any) => l.isDefault && l.rate) || projectRateLines.find((l: any) => l.rate))
      : null;
    const effectiveRate = primaryRateLine?.rate || formData.rate;
    // Same for the billing rate when it is entered per line on a multiple-rate contract
    const effectiveCustomerBillingRate = (showBillingRate && formData.rateStructure === 'multiple')
      ? (primaryRateLine?.clientRate || formData.customerBillingRate)
      : formData.customerBillingRate;

    const contractData = {
      ...formData,
      rate: effectiveRate,
      customerBillingRate: effectiveCustomerBillingRate,
      rateStatutoryBasis: formData.rateStatutoryBasis || 'exclusive',
      casualLoadingIncluded: Boolean(formData.casualLoadingIncluded),
      // While the awards flag is off the form cannot change these, so send back what the
      // contract already holds (the form is seeded from it) instead of clearing it.
      ...(isAuEmployee || !auAwardsEnabled
        ? {
            auAwardCode: formData.auAwardCode || null,
            auAwardFy: formData.auAwardCode ? (formData.auAwardFy || '2026-27') : null,
            auClassificationId: formData.auClassificationId || null,
            auClassificationFixedId: formData.auClassificationFixedId ?? null,
            auClassificationName: formData.auClassificationName || null,
            auWorkState: formData.auWorkState || null,
            auRateMode: formData.auAwardCode ? (formData.auRateMode || 'standard_award') : null,
            auAwardMinHourlyRate: formData.auAwardMinHourlyRate || null,
            auCoveredEntitlements:
              formData.auRateMode === 'negotiated_flat_rate'
                ? formData.auCoveredEntitlements
                : null,
          }
        : {
            auAwardCode: null,
            auAwardFy: null,
            auClassificationId: null,
            auClassificationFixedId: null,
            auClassificationName: null,
            auWorkState: null,
            auRateMode: null,
            auAwardMinHourlyRate: null,
            auCoveredEntitlements: null,
          }),
      // Internal work has no host client. Clear what an earlier Customer Work
      // choice left behind, otherwise that host client keeps access to the
      // contract. customerBillingRate is kept: a business user editing the
      // contract must not wipe the rate SDP entered.
      ...(formData.isForClient ? {} : {
        customerBusinessId: '',
        fixedBillingAmount: '',
        clientBillingType: formData.clientBillingType === 'fixed_price' ? '' : formData.clientBillingType,
      }),
      // Include on-behalf fields for SDP internal users
      onBehalf: isSDPInternal ? formData.onBehalf : false,
      selectedBusinessId: isSDPInternal && formData.onBehalf ? formData.selectedBusinessId : undefined,
      // Convert quote to contract: the server links the quote after the contract exists.
      ...(prefill && !editMode ? { sourceQuoteId: prefill.sourceQuoteId } : {}),
      startDate: formData.startDate,
      endDate: formData.endDate || undefined,
      firstTimesheetStartDate: firstTimesheetStartDate, // Use calculated value
      payFrequency: formData.requiresTimesheet ? (formData.payFrequency || null) : null,
      jobDescription: formData.roleDescription, // Map roleDescription to jobDescription for backend
      // Signed outside the platform: no template, the worker acknowledges an emailed summary.
      signingMode: formData.signingMode,
      templateId: formData.signingMode === 'acknowledgment' ? null : formData.templateId, // Include template ID for contract generation
      // Handle custom role titles properly
      roleTitleId: formData.roleTitleId === 'custom' ? null : formData.roleTitleId,
      status: 'ready_to_issue',
      // SDP billing terms acceptance (only when this save needs one)
      ...(termsNeededNow && billingTermsAcceptance ? { billingTermsAcceptance } : {}),
      // Tier discounts: EDIT always sends the key once hydrated (even [] so
      // clearing works); CREATE omits the key when empty so the legacy payload
      // shape is untouched.
      ...(formData.isForClient &&
         (editMode ? (tierDiscountsHydrated || tierDiscountLines.length > 0) : tierDiscountLines.length > 0)
        ? {
            tierDiscounts: tierDiscountLines.map((t: any) => ({
              monthsAfterStart: t.monthsAfterStart,
              discountPercent: t.discountPercent,
            })),
          }
        : {}),
    };

    // Handle role title data properly
    if (formData.roleTitleId === 'custom') {
      contractData.roleTitleId = null;
      contractData.customRoleTitle = formData.customRoleTitle;
    } else if (formData.roleTitleId && formData.roleTitleId !== 'custom') {
      contractData.roleTitleId = formData.roleTitleId;
      contractData.customRoleTitle = null;
    }
    
    // Remove empty fields (but preserve customRoleTitle even if empty when custom role is selected)
    if (!contractData.roleTitleId) delete contractData.roleTitleId;
    if (!contractData.customRoleTitle && formData.roleTitleId !== 'custom') {
      delete contractData.customRoleTitle;
    }

    createContractMutation.mutate(contractData);
  };

  const estimatedCost = formData.rate ? 
    new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: formData.currency,
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    }).format(parseFloat(formData.rate) * 1.15) // 15% markup for demonstration
    : '$0';

  const selectedCountry = countries.find(c => c.id === formData.countryId);

  // Country-specific engagement types — one list shared with the Quotes editor
  // (shared/engagementTypes.ts). Labels are quoted by the AI primers; edit them there.
  const engagementTypes = getEngagementTypes(
    formData.countryId,
    workers.find((w: any) => w.id === formData.workerId)?.workerType ?? null,
  );

  return {
    step,
    setStep,
    workerSearch,
    setWorkerSearch,
    workerViewMode,
    setWorkerViewMode,
    showPeriodPreview,
    setShowPeriodPreview,
    projectRateLines,
    setProjectRateLines,
    auClientRateUpliftEnabled,
    setAuClientRateUpliftEnabled,
    auClientBaseRate,
    setAuClientBaseRate,
    showPurchaseOrders,
    setShowPurchaseOrders,
    purchaseOrderLines,
    setPurchaseOrderLines,
    tierDiscountLines,
    setTierDiscountLines,
    user,
    navigate,
    isSDPInternal,
    businesses,
    businessesLoading,
    customerBusinessOptions,
    showCreateHostClient,
    setShowCreateHostClient,
    newHostClientName,
    setNewHostClientName,
    newHostClientEmail,
    setNewHostClientEmail,
    newHostClientContact,
    setNewHostClientContact,
    newHostClientAddress,
    setNewHostClientAddress,
    newHostClientSendLogin,
    setNewHostClientSendLogin,
    createHostClientMutation,
    formData,
    setFormData,
    auAwardDetails,
    setAuAwardDetails,
    auMultiBaseInput,
    setAuMultiBaseInput,
    wizardNrcOpen,
    setWizardNrcOpen,
    wizardNrcCheck,
    setWizardNrcCheck,
    isAuEmployee,
    isSdpAdmin,
    statutoryRetirementInfo,
    auAutoStateSource,
    workers,
    isInternalOnBehalf,
    showBillingRate,
    billedParty,
    onBehalfProfileError,
    billingTermsAcceptance,
    setBillingTermsAcceptance,
    billingTermsVersion,
    setBillingTermsVersion,
    billingTermsDialogOpen,
    setBillingTermsDialogOpen,
    billingTermsViewOpen,
    setBillingTermsViewOpen,
    billingTermsSkipped,
    setBillingTermsSkipped,
    setSdpBillingAgentOptIn,
    termsRequired,
    termsMode,
    termsBusinessId,
    termsBusinessName,
    countryEntity,
    isOwnEntity,
    existingTermsAcceptance,
    termsNeededNow,
    termsSatisfied,
    sdpBillingAgentYes,
    invoicingChoiceComplete,
    finalStepBlockedReason,
    shouldGoToStep5,
    isFinalStep,
    workerInviteState,
    filteredWorkers,
    sortedCountries,
    toast,
    aiRoleSuggestEnabled,
    suggestRoleDescriptionMutation,
    roleTitles,
    contractTemplates,
    templatesLoading,
    previewContractMutation,
    createContractMutation,
    tierEffectiveDate,
    isTierPast,
    validateStep4,
    handleSubmit,
    selectedCountry,
    engagementTypes,
    open,
    onOpenChange,
    countries,
    editMode,
    existingContract,
  };
}

export type ContractWizardState = ReturnType<typeof useContractWizard>;
