import { Globe } from "lucide-react";

export function ContractSummaryPanel({ contract }: { contract: any }) {
  if (!contract) return null;
  const titleCase = (s?: string | null) =>
    s ? String(s).replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()) : '—';
  const contractLabel = contract.contractName
    || contract.customRoleTitle
    || contract.roleTitle?.title
    || contract.roleTitle?.name
    || 'Contract';
  const roleLabel = contract.customRoleTitle || contract.roleTitle?.title || contract.roleTitle?.name || titleCase(contract.employmentType);
  const fmt = (d: string | Date | null | undefined) =>
    d ? new Date(d).toLocaleDateString('en-AU', { day: '2-digit', month: 'short', year: 'numeric' }) : '—';
  const startEnd = `${fmt(contract.startDate)} – ${contract.endDate ? fmt(contract.endDate) : 'Ongoing'}`;
  const paymentSchedule = contract.paymentScheduleType === 'days_after'
    ? `${contract.paymentDaysAfterPeriod ?? '—'} day${contract.paymentDaysAfterPeriod === 1 ? '' : 's'} after period end`
    : contract.paymentDay
      ? `On ${contract.paymentDay}`
      : '—';
  const customerName = contract.customerBusiness?.name || contract.clientName || null;

  return (
    <div className="rounded-lg border border-primary-100 bg-primary-50/40 p-4 mb-4">
      <div className="flex items-start justify-between gap-3 pb-3 border-b border-primary-100/60">
        <div className="min-w-0">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-primary-700/80">Contract</div>
          <div className="text-sm font-semibold text-secondary-900 truncate" title={contractLabel}>{contractLabel}</div>
          <div className="text-xs text-secondary-600 truncate">{roleLabel} · {titleCase(contract.employmentType)}</div>
        </div>
        {contract.country?.name && (
          <span className="text-[11px] font-medium text-secondary-700 bg-white border border-secondary-200 rounded-full px-2 py-0.5 inline-flex items-center gap-1 flex-shrink-0">
            <Globe className="h-3 w-3" />{contract.country.name}
          </span>
        )}
      </div>

      <dl className="grid grid-cols-2 gap-x-4 gap-y-2 mt-3 text-xs">
        <div>
          <dt className="text-secondary-500 uppercase tracking-wide text-[10px]">Worker Rate</dt>
          <dd className="font-medium text-secondary-900">
            {contract.rateStructure === 'multiple'
              ? `Multiple rates`
              : `${contract.currency || ''} ${contract.rate ? parseFloat(contract.rate).toLocaleString() : '—'} / ${contract.rateType || ''}`}
          </dd>
        </div>
        <div>
          <dt className="text-secondary-500 uppercase tracking-wide text-[10px]">Contract Dates</dt>
          <dd className="font-medium text-secondary-900">{startEnd}</dd>
        </div>
        {contract.timesheetFrequency && (
          <div>
            <dt className="text-secondary-500 uppercase tracking-wide text-[10px]">Timesheet Frequency</dt>
            <dd className="font-medium text-secondary-900">{titleCase(contract.timesheetFrequency)}</dd>
          </div>
        )}
        {contract.timesheetCalculationMethod && (
          <div>
            <dt className="text-secondary-500 uppercase tracking-wide text-[10px]">Calculation Method</dt>
            <dd className="font-medium text-secondary-900">{titleCase(contract.timesheetCalculationMethod)}</dd>
          </div>
        )}
        {contract.paymentScheduleType && (
          <div>
            <dt className="text-secondary-500 uppercase tracking-wide text-[10px]">Payment Schedule</dt>
            <dd className="font-medium text-secondary-900">{paymentSchedule}</dd>
          </div>
        )}
        {contract.timesheetApproverRole && (
          <div>
            <dt className="text-secondary-500 uppercase tracking-wide text-[10px]">Approved By</dt>
            <dd className="font-medium text-secondary-900">{titleCase(contract.timesheetApproverRole)}</dd>
          </div>
        )}
        {contract.noticePeriodDays != null && (
          <div>
            <dt className="text-secondary-500 uppercase tracking-wide text-[10px]">Notice Period</dt>
            <dd className="font-medium text-secondary-900">{contract.noticePeriodDays} day{contract.noticePeriodDays === 1 ? '' : 's'}</dd>
          </div>
        )}
        {customerName && (
          <div className="col-span-2">
            <dt className="text-secondary-500 uppercase tracking-wide text-[10px]">Host / Customer</dt>
            <dd className="font-medium text-secondary-900 truncate">{customerName}</dd>
          </div>
        )}
      </dl>
    </div>
  );
}
