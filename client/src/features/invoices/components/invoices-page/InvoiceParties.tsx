import { type InvoiceSource, getContractLabel, formatPeriod } from "@/features/invoices/lib/invoicesPage";

/**
 * Single source of truth for "who raised / who pays / which contract / which timesheet"
 * across all 7 invoice tabs in the app.
 */
export function InvoiceParties({ invoice, source }: { invoice: any; source: InvoiceSource }) {
  const fromCountryName = invoice.fromCountry?.name || invoice.fromCountryName || '';
  const toBusinessName = invoice.toBusiness?.name || invoice.toBusinessName || '';
  const fromBusinessName = invoice.fromBusiness?.name || invoice.fromBusinessName || '';

  let raisedBy: React.ReactNode = '—';
  let payableBy: React.ReactNode = '—';

  if (source === 'contractor') {
    const c = invoice.contractor;
    raisedBy = c ? `${c.firstName ?? ''} ${c.lastName ?? ''}`.trim() : '—';
    payableBy = invoice.business?.name || '—';
  } else if (source === 'sdp_services') {
    raisedBy = fromCountryName ? `SDP ${fromCountryName}` : 'SDP Global Pay';
    payableBy = toBusinessName || '—';
  } else if (source === 'customer_billing') {
    raisedBy = (
      <span>
        {fromCountryName ? `SDP ${fromCountryName}` : 'SDP Global Pay'}
        {fromBusinessName && (
          <span className="text-xs text-secondary-500"> · on behalf of {fromBusinessName}</span>
        )}
      </span>
    );
    payableBy = toBusinessName || '—';
  } else if (source === 'business_to_client') {
    raisedBy = fromBusinessName || '—';
    payableBy = toBusinessName || '—';
  }

  const contractLabel = getContractLabel(invoice);
  const ts = invoice.timesheet;
  const periodStart = ts?.periodStart || invoice.periodStart;
  const periodEnd = ts?.periodEnd || invoice.periodEnd;
  const showPeriod = !!(periodStart && periodEnd);

  return (
    <div className="rounded-md border border-secondary-200 bg-secondary-50/50 p-3 space-y-1.5">
      <div className="flex justify-between text-sm">
        <span className="text-secondary-600">Raised by</span>
        <span className="font-medium text-secondary-900 text-right truncate max-w-[60%]">{raisedBy}</span>
      </div>
      <div className="flex justify-between text-sm">
        <span className="text-secondary-600">Payable by</span>
        <span className="font-semibold text-orange-700 text-right truncate max-w-[60%]">{payableBy}</span>
      </div>
      {contractLabel && (
        <div className="flex justify-between text-sm">
          <span className="text-secondary-600">Contract</span>
          <span className="text-secondary-900 text-right truncate max-w-[60%]">{contractLabel}</span>
        </div>
      )}
      {showPeriod && (
        <div className="flex justify-between text-sm">
          <span className="text-secondary-600">Timesheet</span>
          <span className="text-secondary-900 text-right">{formatPeriod(periodStart, periodEnd)}</span>
        </div>
      )}
    </div>
  );
}
