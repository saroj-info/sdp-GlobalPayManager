import { format } from "date-fns";
import { XCircle, Receipt, ChevronUp, ChevronDown, Trash2, Plus, Save, CheckCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Form, FormField, FormItem, FormLabel, FormControl, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import {
  TimesheetEntryTable,
  type TimesheetEntryValue,
} from "@/features/timesheets/components/TimesheetEntryTable";
import { EXPENSE_CATEGORIES } from "@/features/timesheets/lib/timesheetsPage";
import type { TimesheetsPageState } from "@/features/timesheets/hooks/useTimesheetsPage";

/** The create / edit form, used in both dialogs. */
export function TimesheetForm({ page }: { page: TimesheetsPageState }) {
  const {
    form, onSubmit, isEditing, editingTimesheet, periodDates, contractRateType,
    contractRateStructure, contractRateLines, activeTimesheetContract, setShowExpenses,
    showExpenses, expenseLines, totalExpenses, updateExpenseLine, removeExpenseLine,
    addExpenseLine, closeTimesheetDialog, createTimesheetMutation, updateTimesheetMutation,
    submitAfterCreateRef, isWorker,
  } = page;

  return (
    <Form {...form}>
      <form
        onSubmit={form.handleSubmit(onSubmit)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && (e.target as HTMLElement).tagName !== 'TEXTAREA') {
            e.preventDefault();
          }
        }}
        className="space-y-5"
      >
        {isEditing && editingTimesheet?.status === 'rejected' && (
          <div className="rounded-lg border border-red-200 bg-red-50/70 p-3 text-sm text-red-900" data-testid="edit-rejection-banner">
            <div className="text-[11px] font-semibold text-red-700 uppercase tracking-wide mb-1 flex items-center gap-1">
              <XCircle className="h-3 w-3" />This timesheet was rejected
            </div>
            {editingTimesheet.rejectionReason || 'Correct the entries and submit it again.'}
          </div>
        )}
        {/* Period */}
        <div className="flex flex-wrap items-end gap-x-3 gap-y-2" data-testid="section-timesheet-period">
          <FormField control={form.control} name="periodStart" render={({ field }) => (
            <FormItem className="space-y-1">
              <FormLabel className="text-xs text-secondary-600">Period Start</FormLabel>
              <FormControl><Input type="date" {...field} className="h-9 w-[160px]" /></FormControl>
              <FormMessage />
            </FormItem>
          )} />
          <FormField control={form.control} name="periodEnd" render={({ field }) => (
            <FormItem className="space-y-1">
              <FormLabel className="text-xs text-secondary-600">Period End</FormLabel>
              <FormControl><Input type="date" {...field} className="h-9 w-[160px]" /></FormControl>
              <FormMessage />
            </FormItem>
          )} />
          {periodDates.length > 0 && (
            <p className="pb-2 text-sm text-secondary-600" data-testid="text-period-summary">
              <span className="font-semibold text-secondary-900">{periodDates.length} day{periodDates.length === 1 ? '' : 's'}</span>
              {' · '}{format(periodDates[0], 'EEE d MMM')} – {format(periodDates[periodDates.length - 1], 'EEE d MMM yyyy')}
            </p>
          )}
        </div>

        {/* Entry Table */}
        <div className="space-y-3">
          <h3 className="text-sm font-semibold text-foreground">Time Entries</h3>
          <TimesheetEntryTable
            rateType={contractRateType || 'hourly'}
            rateStructure={contractRateStructure}
            rateLines={contractRateLines}
            periodDates={periodDates}
            entries={form.watch('entries') as TimesheetEntryValue[]}
            onChange={(entries) => form.setValue('entries', entries)}
            currency={activeTimesheetContract?.currency}
            contractRateType={activeTimesheetContract?.rateType}
            isForClient={activeTimesheetContract?.isForClient}
            customerBillingRateType={activeTimesheetContract?.customerBillingRateType}
          />
        </div>

        {/* Expenses */}
        <div className="border rounded-lg overflow-hidden">
          <button
            type="button"
            onClick={() => setShowExpenses(!showExpenses)}
            className="w-full flex items-center justify-between px-4 py-3 bg-amber-50 hover:bg-amber-100 transition-colors text-left"
          >
            <div className="flex items-center gap-2">
              <Receipt className="h-4 w-4 text-amber-600" />
              <span className="text-sm font-medium text-amber-800">
                Reimbursable Expenses
                {expenseLines.length > 0 && (
                  <span className="ml-2 text-amber-600">({expenseLines.length} item{expenseLines.length !== 1 ? 's' : ''} · {activeTimesheetContract?.currency || 'AUD'} {totalExpenses.toFixed(2)})</span>
                )}
              </span>
            </div>
            {showExpenses ? <ChevronUp className="h-4 w-4 text-amber-600" /> : <ChevronDown className="h-4 w-4 text-amber-600" />}
          </button>

          {showExpenses && (
            <div className="p-4 space-y-3 bg-white">
              {expenseLines.length === 0 ? (
                <p className="text-xs text-muted-foreground text-center py-2">No expenses added yet. Click below to add one.</p>
              ) : (
                <div className="space-y-2">
                  {expenseLines.map((exp, idx) => (
                    <div key={idx} className="grid grid-cols-[100px_130px_1fr_90px_auto] gap-2 items-center">
                      <Input
                        type="date"
                        value={exp.date}
                        onChange={(e) => updateExpenseLine(idx, { date: e.target.value })}
                        className="h-8 text-xs"
                      />
                      <Select value={exp.category} onValueChange={(v) => updateExpenseLine(idx, { category: v })}>
                        <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                        <SelectContent>
                          {EXPENSE_CATEGORIES.map((c) => (
                            <SelectItem key={c.value} value={c.value}>{c.label}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <Input
                        placeholder="Description *"
                        value={exp.description}
                        onChange={(e) => updateExpenseLine(idx, { description: e.target.value })}
                        className="h-8 text-xs"
                      />
                      <Input
                        type="number"
                        step="0.01"
                        min="0"
                        placeholder="Amount"
                        value={exp.amount}
                        onChange={(e) => updateExpenseLine(idx, { amount: e.target.value })}
                        className="h-8 text-xs"
                      />
                      <Button type="button" variant="ghost" size="sm" className="h-8 w-8 p-0 text-red-400 hover:text-red-600" onClick={() => removeExpenseLine(idx)}>
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  ))}
                  {expenseLines.length > 0 && (
                    <div className="flex justify-end pt-1 border-t text-xs font-medium text-amber-700">
                      Total: {activeTimesheetContract?.currency || 'AUD'} {totalExpenses.toFixed(2)}
                    </div>
                  )}
                </div>
              )}
              <Button type="button" variant="outline" size="sm" onClick={addExpenseLine} className="text-xs">
                <Plus className="h-3 w-3 mr-1" />Add Expense
              </Button>
            </div>
          )}
        </div>

        {/* Notes */}
        <FormField control={form.control} name="notes" render={({ field }) => (
          <FormItem>
            <FormLabel>Notes (Optional)</FormLabel>
            <FormControl>
              <Textarea placeholder="Additional notes about this timesheet..." {...field} rows={2} />
            </FormControl>
            <FormMessage />
          </FormItem>
        )} />

        <div className="flex justify-end flex-wrap gap-2 pt-2">
          <Button type="button" variant="outline" onClick={closeTimesheetDialog}>Cancel</Button>
          {/* Every role can save without submitting and come back to the draft from the list. */}
          <Button
            type="submit"
            variant="outline"
            disabled={createTimesheetMutation.isPending || updateTimesheetMutation.isPending}
            onClick={() => { submitAfterCreateRef.current = false; }}
            data-testid="button-save-draft"
          >
            <Save className="mr-2 h-4 w-4" />
            {isEditing ? 'Save Draft' : 'Save as Draft'}
          </Button>
          <Button
            type="submit"
            disabled={createTimesheetMutation.isPending || updateTimesheetMutation.isPending}
            onClick={() => { submitAfterCreateRef.current = true; }}
            className="bg-green-600 hover:bg-green-700"
            data-testid="button-submit-timesheet"
          >
            <CheckCircle className="mr-2 h-4 w-4" />
            {isWorker || isEditing ? 'Submit for Approval' : 'Create & Submit'}
          </Button>
        </div>
      </form>
    </Form>
  );
}
