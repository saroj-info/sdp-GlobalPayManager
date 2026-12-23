import { HelpCircle, Clock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Popover, PopoverTrigger, PopoverContent } from "@/components/ui/popover";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "@/components/ui/select";
import { adjustPayFrequency, allowedPayFrequencies, PAY_FREQUENCY_LABELS } from "@shared/payPeriods";
import type { ContractWizardState } from "@/features/contracts/hooks/useContractWizard";

/** Timesheets, approver, pay frequency and pay dates. */
export function TimesheetRequirementsCard({ wizard }: { wizard: ContractWizardState }) {
  const { formData, setFormData, editMode, existingContract, setShowPeriodPreview } = wizard;

  return (
    <Card className="bg-secondary-50">
      <CardContent className="p-4">
        <h4 className="font-medium text-secondary-900 mb-4">Timesheet Requirements</h4>
        <div className="space-y-4">
          <div className="flex items-center space-x-3">
            <input
              type="checkbox"
              id="requiresTimesheet"
              data-testid="checkbox-requires-timesheet"
              checked={formData.requiresTimesheet}
              onChange={(e) => setFormData({ ...formData, requiresTimesheet: e.target.checked })}
              className="w-4 h-4 text-primary-600 bg-gray-100 border-gray-300 rounded focus:ring-primary-500"
            />
            <Label htmlFor="requiresTimesheet" className="text-sm font-medium text-secondary-900">
              Worker must submit timesheets
            </Label>
          </div>
  
          {formData.requiresTimesheet && (
            <>
              <div>
                <Label htmlFor="timesheetFrequency">Timesheet Frequency</Label>
                <Select
                  value={formData.timesheetFrequency}
                  onValueChange={(value) => setFormData({
                    ...formData,
                    timesheetFrequency: value,
                    payFrequency: adjustPayFrequency({
                      pay: formData.payFrequency,
                      previousTimesheet: formData.timesheetFrequency,
                      nextTimesheet: value,
                    }),
                  })}
                >
                  <SelectTrigger data-testid="select-timesheet-frequency">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="weekly">Weekly</SelectItem>
                    <SelectItem value="fortnightly">Fortnightly</SelectItem>
                    <SelectItem value="semi_monthly">Semi-monthly</SelectItem>
                    <SelectItem value="monthly">Monthly</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div>
                <Label htmlFor="payFrequency">Pay Frequency</Label>
                <Select
                  value={formData.payFrequency || 'per_timesheet'}
                  onValueChange={(value) => setFormData({ ...formData, payFrequency: value === 'per_timesheet' ? '' : value })}
                >
                  <SelectTrigger id="payFrequency" data-testid="select-pay-frequency">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {/* Only for a contract saved before pay frequency existed. */}
                    {(!formData.payFrequency || (editMode && existingContract?.requiresTimesheet && !existingContract?.payFrequency)) && (
                      <SelectItem value="per_timesheet">Not set (one invoice per timesheet)</SelectItem>
                    )}
                    {allowedPayFrequencies(formData.timesheetFrequency).map((f) => (
                      <SelectItem key={f} value={f}>{PAY_FREQUENCY_LABELS[f]}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <p className="text-xs text-secondary-600 mt-1" data-testid="text-pay-frequency-help">
                  {!formData.payFrequency
                    ? 'Each approved timesheet gets its own invoice, and pay dates count from the end of the timesheet period.'
                    : formData.isForClient
                      ? 'How often the worker is paid. Approved timesheets are combined into one draft invoice per pay period. A week that crosses two periods counts in the one it ends in.'
                      : 'How often the worker is paid. Pay dates count from the end of the pay period.'}
                </p>
              </div>

              <div>
                <Label htmlFor="timesheetCalculationMethod" className="flex items-center gap-2">
                  Period Calculation Method
                  <Popover>
                    <PopoverTrigger asChild>
                      <Button variant="ghost" size="sm" className="p-1 h-auto">
                        <HelpCircle className="h-4 w-4 text-secondary-500" />
                      </Button>
                    </PopoverTrigger>
                    <PopoverContent className="w-80" align="start">
                      <div className="space-y-2">
                        <h4 className="font-semibold text-secondary-900">How Period Calculation Works</h4>
                        <p className="text-sm text-secondary-700">
                          This determines how timesheet periods are calculated:
                        </p>
                        <ul className="text-sm text-secondary-700 space-y-1 list-disc list-inside">
                          <li><strong>Weekly:</strong> Select the week cycle (e.g., Monday-Sunday, Tuesday-Monday). First period starts from contract start date and ends on the last day of that week cycle.</li>
                          <li><strong>Fortnightly Week 1:</strong> Fortnight ends in the week when contract started. First period is partial, second is full fortnight.</li>
                          <li><strong>Fortnightly Week 2:</strong> Fortnight continues into the following week. First period is longer, next is full fortnight.</li>
                          <li><strong>Semi-monthly:</strong> Periods are 1st-15th and 16th-end of month.</li>
                          <li><strong>Monthly:</strong> Specify which day of month the period starts (1-28). Period runs from this day to the day before in the next month.</li>
                        </ul>
                      </div>
                    </PopoverContent>
                  </Popover>
                </Label>
                {formData.timesheetFrequency === 'weekly' && (
                  <Select
                    value={formData.timesheetCalculationMethod}
                    onValueChange={(value) => setFormData({ ...formData, timesheetCalculationMethod: value })}
                  >
                    <SelectTrigger data-testid="select-calculation-method">
                      <SelectValue placeholder="Select week cycle..." />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="monday_sunday">Monday to Sunday</SelectItem>
                      <SelectItem value="tuesday_monday">Tuesday to Monday</SelectItem>
                      <SelectItem value="wednesday_tuesday">Wednesday to Tuesday</SelectItem>
                      <SelectItem value="thursday_wednesday">Thursday to Wednesday</SelectItem>
                      <SelectItem value="friday_thursday">Friday to Thursday</SelectItem>
                      <SelectItem value="saturday_friday">Saturday to Friday</SelectItem>
                      <SelectItem value="sunday_saturday">Sunday to Saturday</SelectItem>
                    </SelectContent>
                  </Select>
                )}
                {formData.timesheetFrequency === 'fortnightly' && (
                  <Select
                    value={formData.timesheetCalculationMethod}
                    onValueChange={(value) => setFormData({ ...formData, timesheetCalculationMethod: value })}
                  >
                    <SelectTrigger data-testid="select-calculation-method">
                      <SelectValue placeholder="Select fortnight cycle..." />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="week_1">Week 1 (Fortnight ends in start week)</SelectItem>
                      <SelectItem value="week_2">Week 2 (Fortnight continues to next week)</SelectItem>
                    </SelectContent>
                  </Select>
                )}
                {formData.timesheetFrequency === 'monthly' && (
                  <Input
                    id="timesheetCalculationMethod"
                    data-testid="input-calculation-method"
                    type="number"
                    min="1"
                    max="28"
                    value={formData.timesheetCalculationMethod}
                    onChange={(e) => setFormData({ ...formData, timesheetCalculationMethod: e.target.value })}
                    placeholder="Period start day (1-28)"
                  />
                )}
                {formData.timesheetFrequency === 'semi_monthly' && (
                  <div className="p-3 bg-secondary-50 rounded-md border border-secondary-200">
                    <p className="text-sm text-secondary-700">
                      Semi-monthly periods: <strong>1st-15th</strong> and <strong>16th-end of month</strong>
                    </p>
                    <input type="hidden" value="1st_15th" onChange={(e) => setFormData({ ...formData, timesheetCalculationMethod: '1st_15th' })} />
                  </div>
                )}
              </div>

              <div>
                <Label className="mb-3 block">Payment Schedule</Label>
                <RadioGroup
                  value={formData.paymentScheduleType}
                  onValueChange={(value) => setFormData({ ...formData, paymentScheduleType: value })}
                  className="space-y-3"
                >
                  <div className="flex items-start space-x-3 p-4 border border-secondary-300 rounded-lg">
                    <RadioGroupItem value="days_after" id="days_after" className="mt-1" />
                    <div className="flex-1">
                      <Label htmlFor="days_after" className="cursor-pointer">
                        <div className="font-medium text-secondary-900">Days After Period End</div>
                        <div className="text-sm text-secondary-600 mt-1">Pay is calculated as number of days after the {formData.payFrequency ? 'pay period' : 'period'} ends</div>
                      </Label>
                      {formData.paymentScheduleType === 'days_after' && (
                        <Input
                          type="number"
                          min="0"
                          value={formData.paymentDaysAfterPeriod}
                          onChange={(e) => setFormData({ ...formData, paymentDaysAfterPeriod: parseInt(e.target.value) || 0 })}
                          placeholder="Number of days"
                          className="mt-2"
                          data-testid="input-payment-days-after-period"
                        />
                      )}
                    </div>
                  </div>
                  <div className="flex items-start space-x-3 p-4 border border-secondary-300 rounded-lg">
                    <RadioGroupItem value="specific_day" id="specific_day" className="mt-1" />
                    <div className="flex-1">
                      <Label htmlFor="specific_day" className="cursor-pointer">
                        <div className="font-medium text-secondary-900">Specific Payment Day</div>
                        <div className="text-sm text-secondary-600 mt-1">Pay on the first occurrence of this day after the {formData.payFrequency ? 'pay period' : 'period'} ends</div>
                      </Label>
                      {formData.paymentScheduleType === 'specific_day' && (
                        <Select
                          value={formData.paymentDay}
                          onValueChange={(value) => setFormData({ ...formData, paymentDay: value })}
                        >
                          <SelectTrigger className="mt-2" data-testid="select-payment-day">
                            <SelectValue placeholder="Select payment day..." />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="monday">Monday</SelectItem>
                            <SelectItem value="tuesday">Tuesday</SelectItem>
                            <SelectItem value="wednesday">Wednesday</SelectItem>
                            <SelectItem value="thursday">Thursday</SelectItem>
                            <SelectItem value="friday">Friday</SelectItem>
                            <SelectItem value="saturday">Saturday</SelectItem>
                            <SelectItem value="sunday">Sunday</SelectItem>
                          </SelectContent>
                        </Select>
                      )}
                    </div>
                  </div>
                </RadioGroup>
              </div>

              <div className="flex items-center space-x-3">
                <Checkbox
                  id="paymentHolidayRule"
                  data-testid="checkbox-payment-holiday-rule"
                  checked={formData.paymentHolidayRule}
                  onCheckedChange={(checked) => setFormData({ ...formData, paymentHolidayRule: checked as boolean })}
                />
                <Label htmlFor="paymentHolidayRule" className="text-sm font-medium text-secondary-900">
                  Pay on previous working day if holiday
                </Label>
              </div>

              {formData.startDate && formData.timesheetCalculationMethod && (
                <div className="pt-2">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setShowPeriodPreview(true)}
                    className="w-full"
                    data-testid="button-preview-periods"
                  >
                    <Clock className="mr-2 h-4 w-4" />
                    Preview Timesheet Periods & Pay Dates
                  </Button>
                </div>
              )}
            </>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
