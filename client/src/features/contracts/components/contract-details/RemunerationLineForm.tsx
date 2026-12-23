/** Add or edit one remuneration line. */
import { useState } from "react";
import { Plus, Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "@/components/ui/select";

export const RemunerationLineForm = ({
  line, contract, isSalary, payItems, payItemById, isSaving, onNewPayItem, onSave, onCancel,
}: {
  line: any;
  contract: any;
  isSalary: boolean;
  payItems: any[];
  payItemById: Map<string, any>;
  isSaving: boolean;
  onNewPayItem: (context: { onCreated: (item: any) => void }) => void;
  onSave: (l: any) => void;
  onCancel: () => void;
}) => {
  const [form, setForm] = useState({ ...line });
  const [validationError, setValidationError] = useState('');
  const selectedPayItem = form.payItemId ? payItemById.get(form.payItemId) : null;
  const handleSave = () => {
    if (!form.payItemId) {
      setValidationError('Pay Item is required');
      return;
    }
    if (!form.amount && form.amount !== 0) {
      setValidationError('Amount is required');
      return;
    }
    setValidationError('');
    const payload: any = {
      ...form,
      // legacy columns are derived from the pay item; keep description in sync for older email/templates that read it
      description: selectedPayItem?.name ?? form.description ?? '',
      type: null,
    };
    onSave(payload);
  };
  return (
    <div className="border border-green-200 rounded-lg p-3 bg-green-50 space-y-3">
      {validationError && (
        <p className="text-xs text-red-600 bg-red-50 border border-red-200 rounded px-2 py-1">{validationError}</p>
      )}
      <div className="grid grid-cols-2 gap-3">
        <div className="col-span-2">
          <label className="text-xs font-medium text-gray-600 mb-1 block">Pay Item</label>
          <div className="flex gap-2">
            <Select
              value={form.payItemId || ''}
              onValueChange={v => {
                const pi = payItemById.get(v);
                setForm({
                  ...form,
                  payItemId: v,
                  amount: form.amount || pi?.defaultAmount || '',
                  frequency: form.frequency || pi?.defaultFrequency || (isSalary ? 'annual' : (contract.rateType || 'hourly')),
                  paymentTrigger: form.paymentTrigger || pi?.defaultPaymentTrigger || 'scheduled',
                });
                setValidationError('');
              }}
            >
              <SelectTrigger className="h-8 text-sm flex-1">
                <SelectValue placeholder="Select a Pay Item" />
              </SelectTrigger>
              <SelectContent>
                {payItems.length === 0 ? (
                  <div className="px-2 py-1.5 text-xs text-muted-foreground">No Pay Items yet — create one</div>
                ) : (
                  payItems.map((pi: any) => (
                    <SelectItem key={pi.id} value={pi.id}>
                      {pi.name}
                      {pi.businessId === null ? ' (Global)' : ''}
                    </SelectItem>
                  ))
                )}
              </SelectContent>
            </Select>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-8 border-green-300 text-green-700 hover:bg-green-50"
              onClick={() => onNewPayItem({
                onCreated: (created) => {
                  setForm((f: any) => ({
                    ...f,
                    payItemId: created.id,
                    amount: f.amount || created.defaultAmount || '',
                    frequency: f.frequency || created.defaultFrequency || (isSalary ? 'annual' : (contract.rateType || 'hourly')),
                    paymentTrigger: f.paymentTrigger || created.defaultPaymentTrigger || 'scheduled',
                  }));
                },
              })}
            >
              <Plus className="h-3 w-3 mr-1" /> New
            </Button>
          </div>
        </div>
        <div>
          <label className="text-xs font-medium text-gray-600 mb-1 block">Amount</label>
          <Input value={form.amount} onChange={e => { setForm({ ...form, amount: e.target.value }); setValidationError(''); }} placeholder={selectedPayItem?.defaultAmount || '0.00'} type="number" step="0.01" className="h-8 text-sm" />
        </div>
        <div>
          <label className="text-xs font-medium text-gray-600 mb-1 block">Frequency</label>
          <Select value={form.frequency || ''} onValueChange={v => setForm({ ...form, frequency: v })}>
            <SelectTrigger className="h-8 text-sm">
              <SelectValue placeholder={selectedPayItem?.defaultFrequency || 'Select'} />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="annual">Annual</SelectItem>
              <SelectItem value="monthly">Monthly</SelectItem>
              <SelectItem value="hourly">Hourly</SelectItem>
              <SelectItem value="daily">Daily</SelectItem>
              <SelectItem value="per_occurrence">Per Occurrence</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div>
          <label className="text-xs font-medium text-gray-600 mb-1 block">Payment Trigger</label>
          <Select value={form.paymentTrigger || ''} onValueChange={v => setForm({ ...form, paymentTrigger: v })}>
            <SelectTrigger className="h-8 text-sm">
              <SelectValue placeholder={selectedPayItem?.defaultPaymentTrigger || 'Select'} />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="scheduled">Scheduled</SelectItem>
              <SelectItem value="timesheet_period">Per Timesheet</SelectItem>
              <SelectItem value="event_triggered">Event</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>
      <div className="flex gap-2 pt-1">
        <Button size="sm" variant="default" onClick={handleSave} disabled={isSaving}>
          <Save className="h-3 w-3 mr-1" />
          Save
        </Button>
        <Button size="sm" variant="outline" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </div>
  );
};
