/** Starting values of the contract wizard: a new contract, an edit, or a quote being converted. */
import { type RateStatutoryBasis } from "@shared/auRateCalculation";
import type { ContractWizardModalProps } from "./contractWizard";

// Initialize form data with existing contract when in edit mode
export const getInitialFormData = ({ editMode, existingContract, prefill, preselectedWorkerId, isSDPInternal }: Pick<ContractWizardModalProps, "editMode" | "existingContract" | "prefill" | "preselectedWorkerId"> & { isSDPInternal: boolean }) => {
  if (editMode && existingContract) {
    return {
      workerId: existingContract.workerId || '',
      contractName: existingContract.contractName || '',
      countryId: existingContract.countryId || '',
      employmentType: existingContract.employmentType || 'contractor',
      roleTitleId: existingContract.roleTitleId || '',
      customRoleTitle: existingContract.customRoleTitle || '',
      roleDescription: existingContract.jobDescription || '',
      templateId: existingContract.templateId || '',
      signingMode: existingContract.signingMode === 'acknowledgment' ? 'acknowledgment' : 'electronic',
      contractorCompliance: existingContract.contractorCompliance || false,
      startDate: existingContract.startDate ? existingContract.startDate.split('T')[0] : '',
      endDate: existingContract.endDate ? existingContract.endDate.split('T')[0] : '',
      rateType: existingContract.rateType || 'annual',
      rate: existingContract.rate?.toString() || '',
      currency: existingContract.currency || 'USD',
      requiresTimesheet: existingContract.requiresTimesheet || false,
      // Preserve DB NULL — don't hydrate seeded UI defaults, or the first
      // Edit-save writes spurious change-log rows for fields the user never
      // touched (null → 'weekly'/'monthly'/... is diffed as a change).
      timesheetFrequency: existingContract.timesheetFrequency ?? '',
      // '' = an older contract invoiced per timesheet; it stays so until someone picks a frequency.
      payFrequency: existingContract.payFrequency
        ?? (existingContract.requiresTimesheet ? '' : (existingContract.timesheetFrequency || 'weekly')),
      timesheetCalculationMethod: existingContract.timesheetCalculationMethod ?? '',
      paymentScheduleType: existingContract.paymentScheduleType ?? '',
      paymentDay: existingContract.paymentDay ?? '',
      paymentDaysAfterPeriod: existingContract.paymentDaysAfterPeriod ?? '',
      paymentHolidayRule: existingContract.paymentHolidayRule !== undefined ? existingContract.paymentHolidayRule : true,
      noticePeriodDays: existingContract.noticePeriodDays ?? '',
      timesheetApproverRole: existingContract.timesheetApproverRole ?? '',
      // Client details
      isForClient: existingContract.isForClient || false,
      clientName: existingContract.clientName || '',
      clientAddress: existingContract.clientAddress || '',
      clientCity: existingContract.clientCity || '',
      clientCountry: existingContract.clientCountry || '',
      clientContactEmail: existingContract.clientContactEmail || '',
      clientContactPhone: existingContract.clientContactPhone || '',
      // Customer invoicing — same rule: no seeded defaults in edit mode.
      billingMode: (existingContract as any).billingMode ?? '',
      invoiceCustomer: existingContract.invoiceCustomer || false,
      customerBusinessId: existingContract.customerBusinessId || '',
      customerBillingRate: existingContract.customerBillingRate?.toString() || '',
      customerBillingRateType: existingContract.customerBillingRateType ?? '',
      customerCurrency: existingContract.customerCurrency ?? '',
      invoicingFrequency: existingContract.invoicingFrequency ?? '',
      paymentTerms: existingContract.paymentTerms ?? '',
      // 3rd party vendor
      thirdPartyBusinessId: existingContract.thirdPartyBusinessId || '',
      // Pay rate structure
      rateStructure: (existingContract as any).rateStructure ?? '',
      rateStatutoryBasis: ((existingContract as any).rateStatutoryBasis ?? 'exclusive') as RateStatutoryBasis,
      casualLoadingIncluded: Boolean((existingContract as any).casualLoadingIncluded),
      totalPackageValue: (existingContract as any).totalPackageValue?.toString() || '',
      // Australian Modern Award / EBA
      auAwardCode: (existingContract as any).auAwardCode || '',
      auAwardFy: (existingContract as any).auAwardFy || '2026-27',
      auClassificationId: (existingContract as any).auClassificationId || '',
      auClassificationFixedId: ((existingContract as any).auClassificationFixedId ?? null) as number | null,
      auClassificationName: (existingContract as any).auClassificationName || '',
      auWorkState: (existingContract as any).auWorkState || '',
      auRateMode: (existingContract as any).auRateMode || 'standard_award',
      auAwardMinHourlyRate: (existingContract as any).auAwardMinHourlyRate?.toString() || '',
      auCoveredEntitlements: Array.isArray((existingContract as any).auCoveredEntitlements)
        ? (existingContract as any).auCoveredEntitlements
        : ([] as string[]),
      // Client billing type
      clientBillingType: (existingContract as any).clientBillingType ?? '',
      fixedBillingAmount: (existingContract as any).fixedBillingAmount?.toString() || '',
      fixedBillingFrequency: (existingContract as any).fixedBillingFrequency ?? '',
      // On-behalf fields for SDP Internal users — derived from audit field on the contract
      onBehalf: isSDPInternal && !!(existingContract.createdOnBehalfOfBusinessId || existingContract.businessId),
      selectedBusinessId: isSDPInternal
        ? (existingContract.createdOnBehalfOfBusinessId || existingContract.businessId || '')
        : '',
      // SDP Entity
      sdpEntityId: existingContract.sdpEntityId || '',
      // Employer: SDP (default) or the business's own legal entity (SaaS)
      employerType: ((existingContract as any).employerType === 'business_entity' ? 'business_entity' : 'sdp') as string,
      businessEntityId: (existingContract as any).businessEntityId || '',
    };
  }
  const base = {
    workerId: preselectedWorkerId || '',
    contractName: '',
    countryId: '',
    employmentType: 'contractor',
    roleTitleId: '',
    customRoleTitle: '',
    roleDescription: '',
    templateId: '',
    signingMode: 'electronic', // 'acknowledgment' = signed outside the platform, no template
    contractorCompliance: false,
    startDate: '',
    endDate: '',
    rateType: 'annual',
    rate: '',
    currency: 'USD',
    requiresTimesheet: false,
    timesheetFrequency: 'weekly',
    payFrequency: 'weekly',
    timesheetCalculationMethod: '',
    paymentScheduleType: 'days_after',
    paymentDay: '',
    paymentDaysAfterPeriod: 3,
    paymentHolidayRule: true,
    noticePeriodDays: 30,
    timesheetApproverRole: 'business',
    // Client details
    isForClient: false,
    clientName: '',
    clientAddress: '',
    clientCity: '',
    clientCountry: '',
    clientContactEmail: '',
    clientContactPhone: '',
    // Customer invoicing
    billingMode: 'invoice_separately' as string,
    invoiceCustomer: false,
    customerBusinessId: '',
    customerBillingRate: '',
    customerBillingRateType: 'hourly',
    customerCurrency: 'USD',
    invoicingFrequency: 'monthly',
    paymentTerms: '30',
    // 3rd party vendor
    thirdPartyBusinessId: '',
    // Pay rate structure
    rateStructure: 'single' as string, // 'single' | 'multiple'
    rateStatutoryBasis: 'exclusive' as RateStatutoryBasis,
    casualLoadingIncluded: false,
    totalPackageValue: '', // for Fixed Salary contracts
    // Australian Modern Award / EBA
    auAwardCode: '',
    auAwardFy: '2026-27',
    auClassificationId: '',
    auClassificationFixedId: null as number | null,
    auClassificationName: '',
    auWorkState: '',
    auRateMode: 'standard_award' as string,
    auAwardMinHourlyRate: '',
    auCoveredEntitlements: ['Ordinary wages', 'Casual loading', 'Overtime', 'Saturday penalties', 'Sunday penalties'] as string[],
    // Client billing type
    clientBillingType: 'rate_based' as string, // 'rate_based' | 'fixed_price'
    fixedBillingAmount: '',
    fixedBillingFrequency: 'monthly' as string,
    // On-behalf fields for SDP Internal users
    onBehalf: false,
    selectedBusinessId: '',
    // SDP Entity
    sdpEntityId: '',
    // Employer: SDP (default) or the business's own legal entity (SaaS)
    employerType: 'sdp' as string,
    businessEntityId: '',
  };
  // Convert quote to contract: the quote's values over the defaults.
  return prefill && !editMode ? { ...base, ...(prefill.formData as Partial<typeof base>) } : base;
};
