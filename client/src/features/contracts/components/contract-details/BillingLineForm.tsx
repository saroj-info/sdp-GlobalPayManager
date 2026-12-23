/** Add or edit one SDP billing line. */
import { useState } from "react";
import { Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";

export const BillingLineForm = ({ line, isForClient, isSaving, onSave, onCancel }: {
  line: any;
  isForClient?: boolean;
  isSaving: boolean;
  onSave: (l: any) => void;
  onCancel: () => void;
}) => {
  const [form, setForm] = useState({ ...line });
  const [validationError, setValidationError] = useState('');
  const handleSave = () => {
    if (!form.description || !form.description.trim()) {
      setValidationError('Description is required');
      return;
    }
    if (!form.rate && form.rate !== 0) {
      setValidationError('Rate is required');
      return;
    }
    setValidationError('');
    onSave(form);
  };
  return (
    <div className="border border-blue-200 rounded-lg p-3 bg-blue-50 space-y-3">
      {validationError && (
        <p className="text-xs text-red-600 bg-red-50 border border-red-200 rounded px-2 py-1">{validationError}</p>
      )}
      <div className="grid grid-cols-2 gap-3">
        <div className="col-span-2">
          <label className="text-xs font-medium text-gray-600 mb-1 block">Description</label>
          <Input value={form.description} onChange={e => { setForm({ ...form, description: e.target.value }); setValidationError(''); }} placeholder="e.g. Management Fee" className={`h-8 text-sm ${validationError && !form.description?.trim() ? 'border-red-400' : ''}`} />
        </div>
        <div>
          <label className="text-xs font-medium text-gray-600 mb-1 block">Type</label>
          <Select value={form.lineType} onValueChange={v => setForm({ ...form, lineType: v })}>
            <SelectTrigger className="h-8 text-sm">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="percentage_of_pay">% of Pay</SelectItem>
              <SelectItem value="fixed_amount">Fixed Amount</SelectItem>
              <SelectItem value="fixed_percentage">Fixed %</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div>
          <label className="text-xs font-medium text-gray-600 mb-1 block">Rate</label>
          <Input value={form.rate} onChange={e => { setForm({ ...form, rate: e.target.value }); setValidationError(''); }} placeholder={form.lineType === 'fixed_amount' ? '500.00' : '0.15'} className="h-8 text-sm" />
        </div>
        <div>
          <label className="text-xs font-medium text-gray-600 mb-1 block">Currency</label>
          <Select value={form.currency || 'USD'} onValueChange={v => setForm({ ...form, currency: v })}>
            <SelectTrigger className="h-8 text-sm">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="AUD">AUD</SelectItem>
              <SelectItem value="NZD">NZD</SelectItem>
              <SelectItem value="USD">USD</SelectItem>
              <SelectItem value="GBP">GBP</SelectItem>
              <SelectItem value="SGD">SGD</SelectItem>
              <SelectItem value="CAD">CAD</SelectItem>
              <SelectItem value="EUR">EUR</SelectItem>
              <SelectItem value="INR">INR</SelectItem>
              <SelectItem value="PHP">PHP</SelectItem>
              <SelectItem value="JPY">JPY</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div>
          <label className="text-xs font-medium text-gray-600 mb-1 block">Frequency</label>
          <Select value={form.frequency} onValueChange={v => setForm({ ...form, frequency: v })}>
            <SelectTrigger className="h-8 text-sm">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="per_timesheet_period">Per Period</SelectItem>
              <SelectItem value="monthly">Monthly</SelectItem>
              <SelectItem value="annual">Annual</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div>
          <label className="text-xs font-medium text-gray-600 mb-1 block">Paid By</label>
          <Select value={form.paidBy || 'business'} onValueChange={v => setForm({ ...form, paidBy: v })}>
            <SelectTrigger className="h-8 text-sm">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="business">Employing Business</SelectItem>
              {isForClient && (
                <SelectItem value="host_client">Host Client</SelectItem>
              )}
            </SelectContent>
          </Select>
        </div>
        <div className="col-span-2 flex items-end">
          <div className="flex items-center gap-2 h-8">
            <Switch checked={form.isActive} onCheckedChange={v => setForm({ ...form, isActive: v })} />
            <span className="text-xs text-gray-600">{form.isActive ? 'Active' : 'Inactive'}</span>
          </div>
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
