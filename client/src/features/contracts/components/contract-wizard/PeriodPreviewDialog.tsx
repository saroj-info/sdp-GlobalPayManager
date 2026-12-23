import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { PeriodScheduleTable } from "@/features/contracts/components/period-schedule-table";
import { payFrequencyLabel } from "@shared/payPeriods";
import { generatePeriodSchedule } from "@shared/timesheetPeriodCalculator";
import type { ContractWizardState } from "@/features/contracts/hooks/useContractWizard";

/** Timesheet periods and pay dates of the contract being entered. */
export function PeriodPreviewDialog({ wizard }: { wizard: ContractWizardState }) {
  const { showPeriodPreview, setShowPeriodPreview, formData } = wizard;

  return (
    <Dialog open={showPeriodPreview} onOpenChange={setShowPeriodPreview}>
      <DialogContent className="max-w-3xl max-h-[80vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Timesheet Periods & Pay Dates Preview</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <div className="bg-secondary-100 p-4 rounded-lg space-y-2">
            <div className="grid grid-cols-2 gap-2 text-sm">
              <div><strong>Timesheet Frequency:</strong> {payFrequencyLabel(formData.timesheetFrequency)}</div>
              {formData.payFrequency && <div><strong>Pay Frequency:</strong> {payFrequencyLabel(formData.payFrequency)}</div>}
              <div><strong>Contract Start Date:</strong> {formData.startDate}</div>
              <div><strong>Calculation Method:</strong> {formData.timesheetCalculationMethod}</div>
              <div><strong>Payment Schedule:</strong> {formData.paymentScheduleType === 'days_after' ? `${formData.paymentDaysAfterPeriod} days after ${formData.payFrequency ? 'pay period' : 'period'} end` : `Every ${formData.paymentDay}`}</div>
            </div>
          </div>

          <div className="border rounded-lg overflow-hidden">
            <PeriodScheduleTable
              payDateClassName="text-accent-600"
              schedule={generatePeriodSchedule({
                startDate: formData.startDate,
                endDate: formData.endDate || null,
                timesheetFrequency: formData.timesheetFrequency,
                timesheetCalculationMethod: formData.timesheetCalculationMethod,
                paymentScheduleType: formData.paymentScheduleType,
                paymentDay: formData.paymentDay,
                paymentDaysAfterPeriod: formData.paymentDaysAfterPeriod,
                payFrequency: formData.payFrequency,
              })}
            />
          </div>

          <p className="text-sm text-secondary-600" data-testid="text-period-preview-note">
            {formData.endDate ? 'Showing periods until contract end date' : 'Showing first 8 periods (contract has no end date)'}
            {formData.payFrequency && '. Timesheets in the same pay period are paid together on one date.'}
          </p>
        </div>
      </DialogContent>
    </Dialog>
  );
}
