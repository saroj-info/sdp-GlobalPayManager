/** Contract document text: merges a template with the contract's data. */
import { eq, inArray } from "drizzle-orm";
import {
  businessEntities,
  payItems,
  thirdPartyBusinesses,
  type ContractTemplate,
} from "@shared/schema";
import { notFound } from "../lib/errors";
import { db } from "../db";
import { getBusinessById } from "./businesses";
import { getRemunerationLinesByContractId } from "./contractLines";
import { getContract } from "./contracts";
import { getContractTemplateById } from "./contractTemplates";
import { getCountryById } from "./countries";
import { getRoleTitle } from "./roleTitles";
import { getWorkerById } from "./workers";

export async function generateContractContent(template: ContractTemplate, variables: Record<string, string>): Promise<string> {
  let content = template.template;

  // Defensive: caller may have passed Date / number / boolean values. Normalise everything to a string
  // so the .trim() / replace() calls below don't blow up on a non-string value.
  const stringifyValue = (v: any): string => {
    if (v === null || v === undefined) return '';
    if (typeof v === 'string') return v;
    if (v instanceof Date) return v.toLocaleDateString();
    if (typeof v === 'number' || typeof v === 'boolean') return String(v);
    return '';
  };
  variables = Object.fromEntries(
    Object.entries(variables).map(([k, v]) => [k, stringifyValue(v)])
  );

  // Replace simple template variables
  Object.entries(variables).forEach(([key, value]) => {
    const regex = new RegExp(`{{\\s*${key}\\s*}}`, 'g');
    // A function, so `$&` and `$1` in a value are kept as typed. The document stays plain text:
    // it is escaped where it is written as HTML, not here.
    content = content.replace(regex, () => value || '');
  });

  // Handle conditional blocks {{#key}}...{{/key}}
  Object.entries(variables).forEach(([key, value]) => {
    if (value && value.trim() !== '') {
      // Show content if variable has value
      const conditionalRegex = new RegExp(`{{#\\s*${key}\\s*}}([\\s\\S]*?){{\\/${key}\\s*}}`, 'g');
      content = content.replace(conditionalRegex, '$1');
    } else {
      // Remove content if variable is empty
      const conditionalRegex = new RegExp(`{{#\\s*${key}\\s*}}[\\s\\S]*?{{\\/${key}\\s*}}`, 'g');
      content = content.replace(conditionalRegex, '');
    }
  });

  // Handle inverted conditional blocks {{^key}}...{{/key}} (show if empty)
  Object.entries(variables).forEach(([key, value]) => {
    if (!value || value.trim() === '') {
      // Show content if variable is empty
      const invertedRegex = new RegExp(`{{\\^\\s*${key}\\s*}}([\\s\\S]*?){{\\/${key}\\s*}}`, 'g');
      content = content.replace(invertedRegex, '$1');
    } else {
      // Remove content if variable has value
      const invertedRegex = new RegExp(`{{\\^\\s*${key}\\s*}}[\\s\\S]*?{{\\/${key}\\s*}}`, 'g');
      content = content.replace(invertedRegex, '');
    }
  });

  return content;
}

// Enhanced contract generation with country-specific overrides and complete data merging
export async function generateUniversalContract(
  templateId: string,
  businessId: string,
  workerId: string,
  contractData: any
): Promise<{ content: string; variables: Record<string, string> }> {
  // Get all required data
  const template = await getContractTemplateById(templateId);
  const business = await getBusinessById(businessId);
  const worker = await getWorkerById(workerId);
  
  if (!template || !business || !worker) {
    throw notFound("Template, business, or worker not found");
  }

  // Employer (who the contract names as the employing entity). From the saved
  // contract when there is one, else from the caller's draft fields. SDP:
  // its entity in `sdpEntityId ?? countryId` (falls back to the business's
  // first country for a draft with no country). Own entity (SaaS): the
  // business's `business_entities` row. The {{sdpEntity*}} variables resolve
  // to whichever applies, so existing templates work unchanged.
  let employerSource: any = contractData || {};
  if (contractData?.contractId) {
    const saved = await getContract(String(contractData.contractId));
    if (saved) employerSource = saved;
  }
  const country = await getCountryById(
    employerSource.sdpEntityId || employerSource.countryId || business.accessibleCountries?.[0] || 'us',
  );
  if (!country) {
    throw notFound("Country not found");
  }
  let ownEntity: typeof businessEntities.$inferSelect | undefined;
  if (employerSource.employerType === 'business_entity' && employerSource.businessEntityId) {
    const [row] = await db.select().from(businessEntities)
      .where(eq(businessEntities.id, String(employerSource.businessEntityId))).limit(1);
    if (row && row.businessId === businessId) ownEntity = row;
  }
  const sdpCountryAddress = `${country.streetAddress || ''}, ${country.city || ''}, ${country.stateProvince || ''} ${country.postalCode || ''}`.trim().replace(/^,\s*|,\s*$/g, '');
  const employer = ownEntity
    ? {
        // The business itself (its approved request; profile snapshot + bank details).
        name: ownEntity.legalName,
        registrationNumber: ownEntity.registrationNumber || '',
        address: ownEntity.address || '',
        taxId: ownEntity.taxIdentificationNumber || '',
        vatNumber: '',
        phone: '', email: '',
        bankName: ownEntity.bankName || '', bankAccount: ownEntity.bankAccountNumber || ownEntity.iban || '',
        swiftCode: ownEntity.swiftBicCode || '',
      }
    : {
        name: country.companyName,
        registrationNumber: country.companyRegistrationNumber || '',
        address: sdpCountryAddress,
        taxId: country.taxIdentificationNumber || '',
        vatNumber: country.vatGstRegistrationNumber || '',
        phone: country.phoneNumber || '', email: country.email || '',
        bankName: country.bankName || '', bankAccount: country.bankAccountNumber || '',
        swiftCode: country.swiftBicCode || '',
      };

  // Format notice period
  let noticePeriod = '';
  let noticePeriodDays = '';
  if (contractData.noticePeriodDays) {
    const days = parseInt(contractData.noticePeriodDays);
    if (!isNaN(days) && days > 0) {
      noticePeriodDays = days.toString();
      noticePeriod = `${days} day${days === 1 ? '' : 's'} notice`;
    }
  }

  // Resolve role title and job description from the saved contract (when available),
  // falling back to whatever the client passed in. Templates rely on these.
  let resolvedRoleTitle = contractData.roleTitle || '';
  let resolvedJobDescription = contractData.jobDescription || contractData.roleDescription || '';
  let resolvedThirdParty: any = null;
  if (contractData.contractId) {
    const contractRow = await getContract(contractData.contractId);
    if (contractRow) {
      if (!resolvedRoleTitle) {
        if (contractRow.roleTitleId) {
          const rt = await getRoleTitle(contractRow.roleTitleId);
          if (rt) resolvedRoleTitle = rt.title || '';
        }
        if (!resolvedRoleTitle && (contractRow as any).customRoleTitle) {
          resolvedRoleTitle = (contractRow as any).customRoleTitle;
        }
      }
      if (!resolvedJobDescription && (contractRow as any).jobDescription) {
        resolvedJobDescription = (contractRow as any).jobDescription;
      }
      if ((contractRow as any).thirdPartyBusinessId) {
        const [tp] = await db.select().from(thirdPartyBusinesses).where(eq(thirdPartyBusinesses.id, (contractRow as any).thirdPartyBusinessId));
        if (tp) resolvedThirdParty = tp;
      }
    }
  }

  // Map rateType → human-friendly salary frequency for older templates
  const salaryFrequencyByRateType: Record<string, string> = {
    annual: 'annually',
    monthly: 'monthly',
    hourly: 'per hour',
    daily: 'per day',
  };

  // Fetch remuneration lines if contractId is provided
  let remunerationLines = '';
  let remunerationLinesTable = '';
  let baseSalary = '';
  let bonus = '';
  let commission = '';
  let allowance = '';

  if (contractData.contractId) {
    const lines = await getRemunerationLinesByContractId(contractData.contractId);
    const lineCurrency = (contractData.rateCurrency as string) || country.currency || '';

    if (lines && lines.length > 0) {
      // Look up pay item names for any lines that link to a pay item but don't already
      // carry the name in `description`
      const payItemIds = Array.from(new Set(
        lines.map((l: any) => l.payItemId).filter((id: any): id is string => !!id)
      ));
      const payItemNameById = new Map<string, string>();
      if (payItemIds.length > 0) {
        const pis = await db.select().from(payItems).where(inArray(payItems.id, payItemIds));
        for (const pi of pis) payItemNameById.set(pi.id, pi.name);
      }
      const labelFor = (line: any) =>
        (line.payItemId && payItemNameById.get(line.payItemId))
        || line.description
        || (line.type ? formatRemunerationType(line.type) : 'Pay Item');

      // Format as HTML table for PDF rendering — Pay Item / Amount / Frequency
      remunerationLinesTable = `
<table border="1" cellpadding="5" cellspacing="0" style="border-collapse: collapse; width: 100%;">
  <thead>
    <tr>
      <th>Pay Item</th>
      <th>Amount</th>
      <th>Frequency</th>
    </tr>
  </thead>
  <tbody>
${lines.map(line => `    <tr>
      <td>${labelFor(line)}</td>
      <td>${lineCurrency} ${parseFloat(line.amount).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
      <td>${line.frequency ? formatRemunerationFrequency(line.frequency) : '—'}</td>
    </tr>`).join('\n')}
  </tbody>
</table>`;

      // Format as simple text list for non-HTML templates
      remunerationLines = lines.map(line =>
        `• ${labelFor(line)} — ${lineCurrency} ${parseFloat(line.amount).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}${line.frequency ? ` (${formatRemunerationFrequency(line.frequency)})` : ''}`
      ).join('\n');

      // Extract individual common remuneration types for easy template access
      lines.forEach(line => {
        const formattedAmount = `${(line as any).currency ?? ''} ${parseFloat(line.amount).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${formatRemunerationFrequency(line.frequency ?? 'annual')}`;
        
        switch (line.type) {
          case 'base_salary':
            baseSalary = formattedAmount;
            break;
          case 'bonus':
            bonus = formattedAmount;
            break;
          case 'commission':
            commission = formattedAmount;
            break;
          case 'allowance':
            allowance = formattedAmount;
            break;
        }
      });
    }
  }

  // Pre-compute reusable strings
  const contractorFullName = `${worker.firstName} ${worker.lastName}`;
  const contractorAddressStr = `${worker.streetAddress || ''}, ${worker.suburb || ''}, ${worker.state || ''} ${worker.postcode || ''}`.trim().replace(/^,\s*|,\s*$/g, '');
  const sdpAddressStr = employer.address;
  const dob = (worker as any).dateOfBirth ? new Date((worker as any).dateOfBirth).toLocaleDateString() : '';

  // Merge all template variables
  const variables: Record<string, string> = {
    // Agreement details
    agreementDate: contractData.agreementDate || new Date().toLocaleDateString(),

    // Business information
    businessName: business.name,
    businessAddress: contractData.businessAddress || '',
    businessRegistrationNumber: contractData.businessRegistrationNumber || '',
    businessTaxId: contractData.businessTaxId || '',
    businessAbn: contractData.businessAbn || contractData.businessRegistrationNumber || '',
    businessContactEmail: contractData.businessContactEmail || (business as any).contactEmail || '',
    businessContactPhone: contractData.businessContactPhone || '',
    businessEmail: contractData.businessContactEmail || (business as any).contactEmail || '',
    businessPhone: contractData.businessContactPhone || '',
    businessContactPerson: contractData.businessContactPerson || (business as any).contactName || '',
    businessContactTitle: contractData.businessContactTitle || '',

    // Contractor information (canonical)
    contractorName: contractorFullName,
    contractorAddress: contractorAddressStr,
    contractorEmail: worker.email,
    contractorBusinessName: worker.businessName || '',

    // Worker aliases (match Variable Helper UI labels)
    workerName: contractorFullName,
    workerFirstName: worker.firstName,
    workerLastName: worker.lastName,
    workerEmail: worker.email,
    workerPhone: (worker as any).phoneNumber || '',
    workerAddress: contractorAddressStr,
    workerDateOfBirth: dob,
    workerTaxFileNumber: (worker as any).taxFileNumber || (worker as any).ssn || (worker as any).niNumber || (worker as any).irdNumber || (worker as any).sin || '',
    workerBankName: (worker as any).bankName || '',
    workerBankAccount: (worker as any).accountNumber || '',
    workerBsb: (worker as any).bsb || '',

    // Service details
    serviceDescription: contractData.serviceDescription || '',
    startDate: contractData.startDate || '',
    endDate: contractData.endDate || '',
    rateAmount: contractData.rateAmount || '',
    rateCurrency: contractData.rateCurrency || country.currency,
    rateType: contractData.rateType || 'hour',

    // Contract aliases (match Variable Helper UI labels)
    contractTitle: contractData.contractTitle || resolvedRoleTitle || contractData.serviceDescription || '',
    contractType: contractData.contractType || contractData.employmentType || '',
    salaryAmount: contractData.rateAmount || '',
    currency: contractData.rateCurrency || country.currency,
    workLocation: contractData.workLocation || '',
    reportingManager: contractData.reportingManager || '',
    department: contractData.department || '',
    probationPeriod: contractData.probationPeriod || '',
    holidayEntitlement: contractData.holidayEntitlement || '',

    // Role + duties (resolved from saved contract or contractData fallback)
    roleTitle: resolvedRoleTitle,
    jobTitle: resolvedRoleTitle,
    position: resolvedRoleTitle,
    workerRole: resolvedRoleTitle,
    jobDescription: resolvedJobDescription,
    roleDescription: resolvedJobDescription,
    duties: resolvedJobDescription,

    // Employee-flavoured aliases (older templates use {{employeeXxx}} instead of {{workerXxx}})
    employeeName: contractorFullName,
    employeeFirstName: worker.firstName,
    employeeLastName: worker.lastName,
    employeeEmail: worker.email,
    employeePhone: (worker as any).phoneNumber || '',
    employeeAddress: contractorAddressStr,
    employeeDateOfBirth: dob,
    employeeSSNLast4: ((worker as any).ssn || '').slice(-4),

    // Salary frequency derived from rateType when not explicitly supplied
    salaryFrequency: contractData.salaryFrequency || salaryFrequencyByRateType[contractData.rateType || ''] || '',

    // Third-party business (when this contract is for a third-party-supplied worker)
    thirdPartyBusinessName: contractData.thirdPartyBusinessName || resolvedThirdParty?.name || '',
    thirdPartyContactPerson: contractData.thirdPartyContactPerson || resolvedThirdParty?.contactPerson || '',
    thirdPartyContactEmail: contractData.thirdPartyContactEmail || resolvedThirdParty?.email || '',
    thirdPartyContactPhone: contractData.thirdPartyContactPhone || resolvedThirdParty?.phone || '',
    thirdPartyAddress: contractData.thirdPartyAddress || '',
    thirdPartyRegistrationNumber: contractData.thirdPartyRegistrationNumber || '',
    thirdPartyTaxId: contractData.thirdPartyTaxId || '',

    // Notice period
    noticePeriod: noticePeriod,
    noticePeriodDays: noticePeriodDays,

    // Remuneration details
    remunerationLines: remunerationLines,
    remunerationLinesTable: remunerationLinesTable,
    baseSalary: baseSalary,
    bonus: bonus,
    commission: commission,
    allowance: allowance,

    // Employer details (SDP's entity, or the business's own entity in SaaS
    // mode) - canonical. Names keep the historical sdp* prefix.
    sdpEntityName: employer.name,
    sdpRegistrationNumber: employer.registrationNumber,
    sdpAddress: sdpAddressStr,
    sdpTaxId: employer.taxId,
    sdpCountry: country.name,

    // Aliases (match Variable Helper UI labels)
    sdpEntityAddress: sdpAddressStr,
    sdpEntityTaxId: employer.taxId,
    sdpEntityVatNumber: employer.vatNumber,
    sdpEntityPhone: employer.phone,
    sdpEntityEmail: employer.email,
    sdpEntityBankName: employer.bankName,
    sdpEntityBankAccount: employer.bankAccount,
    sdpEntitySwiftCode: employer.swiftCode,

    // Neutral employer names, same values
    employerName: employer.name,
    employerAddress: sdpAddressStr,
    employerTaxId: employer.taxId,
    employerRegistrationNumber: employer.registrationNumber,

    // Legal jurisdiction (default to business country, can be overridden)
    governingLaw: contractData.governingLaw || `the laws of ${country.name}`,
    disputeVenue: contractData.disputeVenue || country.name,
  };

  // Passthrough for any ad-hoc template variable supplied by the caller via contractData
  // (e.g. {{flsaClassification}}, {{stateOfEmployment}}, {{benefitsDescription}}, {{workSchedule}}).
  // Explicit canonical fields above always win — this only fills in keys that aren't already set.
  if (contractData && typeof contractData === 'object') {
    for (const [k, v] of Object.entries(contractData)) {
      if (variables[k] !== undefined && variables[k] !== '') continue;
      if (v === null || v === undefined) continue;
      const s = typeof v === 'string' ? v : (typeof v === 'number' || typeof v === 'boolean' ? String(v) : '');
      if (s) variables[k] = s;
    }
  }

  // Generate final contract content
  let content = await generateContractContent(template, variables);

  // If template has no placeholders, key details won't appear in the document.
  // Append a structured contract details section so the information is always present.
  const hasPlaceholders = template.template.includes('{{');
  if (!hasPlaceholders) {
    const detailsSection = `

---

## CONTRACT DETAILS

**Date of Agreement:** ${variables.agreementDate}

**Business:** ${variables.businessName}

**Contractor:** ${variables.contractorName}
${variables.contractorEmail ? `**Email:** ${variables.contractorEmail}` : ''}
${variables.contractorAddress ? `**Address:** ${variables.contractorAddress}` : ''}

**Service Description:** ${variables.serviceDescription || 'As agreed between parties'}

**Commencement Date:** ${variables.startDate}
${variables.endDate ? `**End Date:** ${variables.endDate}` : '**Duration:** Ongoing until terminated'}

**Rate:** ${variables.rateCurrency} ${variables.rateAmount} per ${variables.rateType}

${variables.noticePeriod ? `**Notice Period:** ${variables.noticePeriod}` : ''}

**${ownEntity ? 'Employer' : 'SDP Entity'}:** ${variables.sdpEntityName}
${variables.sdpAddress ? `**${ownEntity ? 'Employer' : 'SDP'} Address:** ${variables.sdpAddress}` : ''}
${variables.sdpCountry ? `**Jurisdiction:** ${variables.sdpCountry}` : ''}

${variables.remunerationLines ? `**Remuneration Breakdown:**\n${variables.remunerationLines}` : ''}

`;
    content += detailsSection;
  }

  return { content, variables };
}

// Helper method to format remuneration type for display
function formatRemunerationType(type: string): string {
  const typeMap: Record<string, string> = {
    'base_salary': 'Base Salary',
    'bonus': 'Bonus',
    'commission': 'Commission',
    'allowance': 'Allowance',
    'overtime': 'Overtime',
    'other': 'Other'
  };
  return typeMap[type] || type;
}

// Helper method to format remuneration frequency for display
function formatRemunerationFrequency(frequency: string): string {
  const frequencyMap: Record<string, string> = {
    'annual': 'Annual',
    'monthly': 'Monthly',
    'per_occurrence': 'Per Occurrence',
    'hourly': 'Hourly',
    'daily': 'Daily'
  };
  return frequencyMap[frequency] || frequency;
}
