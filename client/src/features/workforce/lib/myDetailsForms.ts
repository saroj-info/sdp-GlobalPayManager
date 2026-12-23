/** Types of the My Details forms. */
export type PersonalDetailsData = {
  firstName: string;
  lastName: string;
  email: string;
  phoneNumber: string;
  dateOfBirth: string;
  streetAddress: string;
  suburb: string;
  state: string;
  postcode: string;
  countryId: string;
  emergencyContactName?: string;
  emergencyContactRelationship?: string;
  emergencyContactPhone?: string;
  emergencyContactEmail?: string;
};

export type BusinessStructureData = {
  businessStructure: 'sole_trader' | 'company' | 'partnership' | 'trust';
  businessName?: string;
  businessAddress?: string;
  businessPhone?: string;
  businessEmail?: string;
  abn?: string;
  acn?: string;
  irdNumber?: string;
  ein?: string;
  utrNumber?: string;
  businessNumber?: string;
  gstRegistered: boolean;
  gstNumber?: string;
};

export type BankDetailsData = {
  accountName: string;
  bankName: string;
  bsb?: string;
  accountNumber: string;
  iban?: string;
  swiftCode?: string;
  // Australia - Superannuation
  superFundName?: string;
  superFundAbn?: string;
  superMemberNumber?: string;
  superFundAddress?: string;
  // New Zealand - KiwiSaver
  kiwiSaverProvider?: string;
  kiwiSaverNumber?: string;
  // USA - 401k
  plan401kProvider?: string;
  plan401kNumber?: string;
  // UK - Pension
  pensionProvider?: string;
  pensionNumber?: string;
  // Canada - CPP/QPP
  cppNumber?: string;
  qppNumber?: string;
};

export type TaxDetailsData = {
  taxFileNumber?: string;
  abn?: string;
  acn?: string;
  gstRegistered: boolean;
  gstNumber?: string;
  // New Zealand
  irdNumber?: string;
  // USA
  ssn?: string;
  ein?: string;
  // UK
  niNumber?: string;
  utrNumber?: string;
  // Canada
  sin?: string;
  businessNumber?: string;
  // Additional tax declaration fields
  taxFreeThreshold?: boolean;
  studentLoan?: boolean;
  seniorsTaxOffset?: boolean;
  residencyStatus?: string;
  taxCode?: string;
  kiwiSaverMember?: boolean;
  studentLoanDeduction?: boolean;
  filingStatus?: string;
  multipleJobs?: boolean;
  dependents?: number;
  additionalWithholding?: string;
  pensionContribution?: boolean;
  basicPersonalAmount?: boolean;
  spouseAmount?: boolean;
  dependentAmount?: number;
  additionalDeductions?: string;
};

// Same list as the business-side view-worker-modal (IBAN countries).
export const IBAN_COUNTRY_IDS = new Set(['uk', 'ie']);
