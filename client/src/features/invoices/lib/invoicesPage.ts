/** Types and formatting of the invoices page. */
export interface Invoice {
  id: string;
  invoiceNumber: string;
  invoiceDate: string;
  dueDate: string;
  periodStart: string;
  periodEnd: string;
  description?: string;
  hoursWorked?: string;
  hourlyRate?: string;
  subtotal: string;
  taxAmount: string;
  totalAmount: string;
  currency: string;
  status: string;
  notes?: string;
  timesheetId?: string;
  contractId?: string;
  submittedAt?: string;
  reviewedAt?: string;
  paidAt?: string | Date | null;
  createdAt: string;
  contractor: {
    id: string;
    firstName: string;
    lastName: string;
    email: string;
    country: {
      name: string;
      code: string;
    };
  };
  business: {
    id: string;
    name: string;
  };
}

export interface SdpInvoice {
  id: string;
  invoiceNumber: string;
  fromCountryId: string;
  fromCountryName: string;
  toBusinessId: string;
  toBusinessName: string;
  serviceType: string;
  description: string;
  subtotal: string;
  gstVatAmount: string;
  gstVatRate: string;
  totalAmount: string;
  currency: string;
  invoiceDate: string;
  dueDate: string;
  periodStart?: string;
  periodEnd?: string;
  status: string;
  isCrossBorder: boolean;
  createdAt: string;
  issuerName?: string;
  paidAt?: string | Date | null;
}

export const statusColors = {
  draft: "bg-gray-100 text-gray-800",
  submitted: "bg-blue-100 text-blue-800",
  under_review: "bg-yellow-100 text-yellow-800",
  approved: "bg-green-100 text-green-800",
  rejected: "bg-red-100 text-red-800",
  paid: "bg-purple-100 text-purple-800",
};

export type InvoiceSource = 'contractor' | 'sdp_services' | 'customer_billing' | 'business_to_client';

export function getContractLabel(invoice: any): string | null {
  const c = invoice?.contract;
  if (!c) return null;
  return (
    c.contractName ||
    c.customRoleTitle ||
    c.roleTitle?.title ||
    c.roleTitle?.name ||
    c.jobTitle ||
    null
  );
}

// Older line-item descriptions stored a raw `Date.toString()` chunk
// ("Fri May 15 2026 00:00:00 GMT+0000 (Coordinated Universal Time)"). Scrub
// those to `YYYY-MM-DD` at render time so the card stays readable.
export function formatLineItemDescription(description: string | null | undefined): string {
  if (!description) return '';
  return description.replace(
    /([A-Z][a-z]{2} [A-Z][a-z]{2} \d{1,2} \d{4}) \d{2}:\d{2}:\d{2} GMT[+-]\d{4} \([^)]*\)/g,
    (_match, head) => {
      const d = new Date(head);
      if (isNaN(d.getTime())) return head;
      return d.toISOString().slice(0, 10);
    },
  );
}

export function formatPeriod(start: string | Date, end: string | Date): string {
  const fmt = (d: string | Date) => new Date(d).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
  return `${fmt(start)} – ${fmt(end)}`;
}
