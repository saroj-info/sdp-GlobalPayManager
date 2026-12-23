/** Which tax, pension and business number fields each country asks for. */
import { z } from "zod";

// Country-specific field configurations
export const getCountryTaxFields = (countryId: string) => {
  switch (countryId) {
    case 'au':
      return [
        { name: 'taxFileNumber', label: 'Tax File Number (TFN)', placeholder: '123 456 789', required: true },
        { name: 'abn', label: 'Australian Business Number (ABN)', placeholder: '12 345 678 901', required: false },
        { name: 'acn', label: 'Australian Company Number (ACN)', placeholder: '123 456 789', required: false },
        { name: 'gstRegistered', label: 'GST Registered', type: 'checkbox' },
        { name: 'gstNumber', label: 'GST Number', placeholder: '12 345 678 901', required: false }
      ];
    case 'nz':
      return [
        { name: 'irdNumber', label: 'IRD Number', placeholder: '123-456-789', required: true }
      ];
    case 'us':
      return [
        { name: 'ssn', label: 'Social Security Number (SSN)', placeholder: '123-45-6789', required: true },
        { name: 'ein', label: 'Employer Identification Number (EIN)', placeholder: '12-3456789', required: false }
      ];
    case 'uk':
      return [
        { name: 'niNumber', label: 'National Insurance Number', placeholder: 'AB123456C', required: true },
        { name: 'utrNumber', label: 'Unique Taxpayer Reference (UTR)', placeholder: '1234567890', required: false }
      ];
    case 'ca':
      return [
        { name: 'sin', label: 'Social Insurance Number (SIN)', placeholder: '123 456 789', required: true },
        { name: 'businessNumber', label: 'Business Number', placeholder: '123456789RP0001', required: false }
      ];
    default:
      return [
        { name: 'taxFileNumber', label: 'Tax Identification Number', placeholder: 'Enter tax ID', required: true }
      ];
  }
};

export const getCountryPensionFields = (countryId: string) => {
  switch (countryId) {
    case 'au':
      return [
        { name: 'superFundName', label: 'Superannuation Fund Name', placeholder: 'e.g., AustralianSuper', required: true },
        { name: 'superFundAbn', label: 'Super Fund ABN', placeholder: '12 345 678 901', required: true },
        { name: 'superMemberNumber', label: 'Member Number', placeholder: 'Your member number', required: true },
        { name: 'superFundAddress', label: 'Super Fund Address', placeholder: 'Fund postal address', required: false }
      ];
    case 'nz':
      return [
        { name: 'kiwiSaverProvider', label: 'KiwiSaver Provider', placeholder: 'e.g., ANZ KiwiSaver', required: false },
        { name: 'kiwiSaverNumber', label: 'KiwiSaver Number', placeholder: 'Your member number', required: false }
      ];
    case 'us':
      return [
        { name: 'plan401kProvider', label: '401(k) Plan Provider', placeholder: 'e.g., Fidelity', required: false },
        { name: 'plan401kNumber', label: '401(k) Account Number', placeholder: 'Your account number', required: false }
      ];
    case 'uk':
      return [
        { name: 'pensionProvider', label: 'Pension Provider', placeholder: 'e.g., NEST', required: false },
        { name: 'pensionNumber', label: 'Pension Number', placeholder: 'Your pension number', required: false }
      ];
    case 'ca':
      return [
        { name: 'cppNumber', label: 'Canada Pension Plan (CPP) Number', placeholder: 'Your CPP number', required: false },
        { name: 'qppNumber', label: 'Quebec Pension Plan (QPP) Number', placeholder: 'Your QPP number', required: false }
      ];
    default:
      return [];
  }
};

// Country-specific tax declaration configurations
export const getCountryTaxDeclaration = (countryId: string) => {
  switch (countryId) {
    case 'au':
      return {
        title: 'Tax File Number Declaration',
        description: 'Complete your TFN declaration for payroll purposes',
        fields: [
          { name: 'taxFileNumber', label: 'Tax File Number (TFN)', placeholder: '123 456 789', required: true, type: 'text' },
          { name: 'taxFreeThreshold', label: 'Claim Tax-Free Threshold', type: 'checkbox', description: 'Tick if this is your main job and you want to claim the tax-free threshold' },
          { name: 'studentLoan', label: 'HELP/Student Loan Debt', type: 'checkbox', description: 'Tick if you have a Higher Education Loan Program (HELP) debt' },
          { name: 'seniorsTaxOffset', label: 'Seniors Tax Offset', type: 'checkbox', description: 'Tick if you are eligible for seniors tax offset' },
          { name: 'residencyStatus', label: 'Tax Residency Status', type: 'select', options: [
            { value: 'resident', label: 'Australian Resident for Tax Purposes' },
            { value: 'foreign_resident', label: 'Foreign Resident' },
            { value: 'working_holiday', label: 'Working Holiday Maker' }
          ]}
        ]
      };
    case 'nz':
      return {
        title: 'Tax Code Declaration', 
        description: 'Complete your tax code declaration for PAYE purposes',
        fields: [
          { name: 'irdNumber', label: 'IRD Number', placeholder: '123-456-789', required: true, type: 'text' },
          { name: 'taxCode', label: 'Tax Code', type: 'select', options: [
            { value: 'M', label: 'M - Main source of income' },
            { value: 'S', label: 'S - Secondary source of income' },
            { value: 'SB', label: 'SB - Secondary source with benefit' },
            { value: 'SH', label: 'SH - Secondary source higher rate' }
          ]},
          { name: 'kiwiSaverMember', label: 'KiwiSaver Member', type: 'checkbox', description: 'Tick if you are a KiwiSaver member' },
          { name: 'studentLoanDeduction', label: 'Student Loan Deduction', type: 'checkbox', description: 'Tick if you have a student loan requiring deductions' }
        ]
      };
    case 'us':
      return {
        title: 'Form W-4 (Employee\'s Withholding Certificate)',
        description: 'Complete your federal tax withholding information',
        fields: [
          { name: 'ssn', label: 'Social Security Number', placeholder: '123-45-6789', required: true, type: 'text' },
          { name: 'filingStatus', label: 'Filing Status', type: 'select', options: [
            { value: 'single', label: 'Single or Married filing separately' },
            { value: 'married_joint', label: 'Married filing jointly' },
            { value: 'head_household', label: 'Head of household' }
          ]},
          { name: 'multipleJobs', label: 'Multiple Jobs or Spouse Works', type: 'checkbox', description: 'Check if you have multiple jobs or are married filing jointly and spouse also works' },
          { name: 'dependents', label: 'Number of Dependents', type: 'number', placeholder: '0' },
          { name: 'additionalWithholding', label: 'Additional Withholding Amount', type: 'text', placeholder: '$0' }
        ]
      };
    case 'uk':
      return {
        title: 'PAYE Tax Declaration',
        description: 'Complete your PAYE tax and National Insurance information',
        fields: [
          { name: 'niNumber', label: 'National Insurance Number', placeholder: 'AB123456C', required: true, type: 'text' },
          { name: 'taxCode', label: 'Tax Code', placeholder: '1257L', type: 'text', description: 'Your current tax code (if known)' },
          { name: 'studentLoan', label: 'Student Loan Plan', type: 'select', options: [
            { value: 'none', label: 'No student loan' },
            { value: 'plan1', label: 'Plan 1' },
            { value: 'plan2', label: 'Plan 2' },
            { value: 'postgrad', label: 'Postgraduate loan' }
          ]},
          { name: 'pensionContribution', label: 'Pension Auto-Enrolment', type: 'checkbox', description: 'Opt into workplace pension auto-enrolment' }
        ]
      };
    case 'ca':
      return {
        title: 'TD1 Tax Declaration',
        description: 'Complete your personal tax credits and deductions',
        fields: [
          { name: 'sin', label: 'Social Insurance Number (SIN)', placeholder: '123 456 789', required: true, type: 'text' },
          { name: 'basicPersonalAmount', label: 'Basic Personal Amount', type: 'checkbox', description: 'Claim basic personal amount' },
          { name: 'spouseAmount', label: 'Spouse or Common-law Partner Amount', type: 'checkbox', description: 'Claim spouse amount if applicable' },
          { name: 'dependentAmount', label: 'Amount for Eligible Dependents', type: 'number', placeholder: '0' },
          { name: 'additionalDeductions', label: 'Additional Tax Deductions', type: 'text', placeholder: '$0' }
        ]
      };
    default:
      return {
        title: 'Tax Declaration',
        description: 'Complete your tax information for payroll purposes',
        fields: [
          { name: 'taxFileNumber', label: 'Tax Identification Number', placeholder: 'Enter tax ID', required: true, type: 'text' }
        ]
      };
  }
};

// Business identifiers a contractor enters, by `countries.id`. Only columns
// that exist on `workers` are listed (NZ has no NZBN column today).
export const getContractorBusinessIdFields = (countryId: string | null) => {
  switch (countryId) {
    case 'au':
      return [
        { name: 'abn', label: 'ABN (Australian Business Number)', placeholder: '12 345 678 901' },
        { name: 'acn', label: 'ACN (Australian Company Number)', placeholder: '123 456 789' },
      ];
    case 'nz':
      return [{ name: 'irdNumber', label: 'IRD Number', placeholder: '123-456-789' }];
    case 'us':
      return [{ name: 'ein', label: 'EIN (Employer Identification Number)', placeholder: '12-3456789' }];
    case 'uk':
      return [{ name: 'utrNumber', label: 'UTR (Unique Taxpayer Reference)', placeholder: '1234567890' }];
    case 'ca':
      return [{ name: 'businessNumber', label: 'Business Number (BN)', placeholder: '123456789RP0001' }];
    default:
      return [];
  }
};

// Name of the indirect tax a contractor may be registered for.
export const getIndirectTaxLabel = (countryId: string | null): string => {
  switch (countryId) {
    case 'au': case 'nz': case 'sg': case 'in': case 'ca': return 'GST';
    case 'uk': case 'ie': case 'ph': return 'VAT';
    case 'us': return 'Sales tax';
    case 'jp': return 'Consumption tax';
    default: return 'GST/VAT';
  }
};

export const getPensionHeading = (countryId: string | null): string => {
  switch (countryId) {
    case 'au': return 'Superannuation Details';
    case 'nz': return 'KiwiSaver Details';
    case 'us': return '401(k) Details';
    case 'uk': return 'Workplace Pension Details';
    case 'ca': return 'CPP / QPP Details';
    default: return 'Pension Details';
  }
};

export type TaxFieldSpec = { name: string; label: string; type?: string; required?: boolean };

// Required rules follow the country's declaration (TFN in AU, IRD number in
// NZ, SSN in the US ...), so the resolver is built per country.
export const buildTaxSchema = (fields: TaxFieldSpec[]) =>
  z.object(
    Object.fromEntries(
      fields.map((f) => {
        if (f.type === 'checkbox') return [f.name, z.boolean().optional()];
        if (f.type === 'number') return [f.name, z.coerce.number().optional()];
        return [f.name, f.required ? z.string().min(1, `${f.label} is required`) : z.string().optional()];
      }),
    ),
  );
