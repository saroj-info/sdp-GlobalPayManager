import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { apiRequest, queryClient } from "@/lib/queryClient";

export function NewPayItemDialog({
  open,
  onOpenChange,
  onCreated,
  defaultCountryId,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated: (item: any) => void;
  defaultCountryId?: string;
}) {
  const { toast } = useToast();
  const [form, setForm] = useState<any>({
    name: '',
    type: 'earnings',
    countryId: defaultCountryId || null,
    defaultAmount: '',
    defaultFrequency: '',
    defaultPaymentTrigger: '',
  });

  const { data: countries = [] } = useQuery<any[]>({
    queryKey: ['/api/countries'],
    queryFn: async () => (await apiRequest('GET', '/api/countries')).json(),
  });

  const createMutation = useMutation({
    mutationFn: async (payload: any) => {
      const res = await apiRequest('POST', '/api/pay-items', payload);
      return res.json();
    },
    onSuccess: (created) => {
      queryClient.invalidateQueries({ queryKey: ['/api/pay-items'] });
      toast({ title: 'Pay Item created', description: created.name });
      onCreated(created);
    },
    onError: (e: any) => toast({ title: 'Failed to create Pay Item', description: e.message, variant: 'destructive' }),
  });

  const handleSave = () => {
    if (!form.name?.trim()) {
      toast({ title: 'Name required', variant: 'destructive' });
      return;
    }
    const payload: any = {
      name: form.name.trim(),
      type: form.type,
      countryId: form.countryId || null,
      defaultAmount: form.defaultAmount === '' ? null : form.defaultAmount,
      defaultFrequency: form.defaultFrequency || null,
      defaultPaymentTrigger: form.defaultPaymentTrigger || null,
    };
    createMutation.mutate(payload);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>New Pay Item</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <div>
            <label className="text-xs font-medium text-gray-600 mb-1 block">Pay Item</label>
            <Input value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} placeholder="e.g. Superannuation" className="h-9 text-sm" />
          </div>
          <div>
            <label className="text-xs font-medium text-gray-600 mb-1 block">Country</label>
            <Select value={form.countryId || 'all'} onValueChange={v => setForm({ ...form, countryId: v === 'all' ? null : v })}>
              <SelectTrigger className="h-9 text-sm"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Countries</SelectItem>
                {countries.map((c: any) => (
                  <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <label className="text-xs font-medium text-gray-600 mb-1 block">Type</label>
            <Select value={form.type} onValueChange={v => setForm({ ...form, type: v })}>
              <SelectTrigger className="h-9 text-sm"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="earnings">Earnings</SelectItem>
                <SelectItem value="discretionary_earnings">Discretionary Earnings</SelectItem>
                <SelectItem value="addition_before_tax">Addition Before Tax</SelectItem>
                <SelectItem value="deduction_before_tax">Deduction Before Tax</SelectItem>
                <SelectItem value="addition_after_tax">Addition After Tax</SelectItem>
                <SelectItem value="deduction_after_tax">Deduction After Tax</SelectItem>
                <SelectItem value="retirement_benefits">Retirement Benefits</SelectItem>
              </SelectContent>
            </Select>
          </div>
          {/* Optional Pay Item defaults — set per contract instead of on the Pay Item itself
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-medium text-gray-600 mb-1 block">Default Amount</label>
              <Input value={form.defaultAmount} onChange={e => setForm({ ...form, defaultAmount: e.target.value })} placeholder="Optional" type="number" step="0.01" className="h-9 text-sm" />
            </div>
            <div>
              <label className="text-xs font-medium text-gray-600 mb-1 block">Pay Frequency</label>
              <Select value={form.defaultFrequency || ''} onValueChange={v => setForm({ ...form, defaultFrequency: v })}>
                <SelectTrigger className="h-9 text-sm"><SelectValue placeholder="Optional" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="annual">Annual</SelectItem>
                  <SelectItem value="monthly">Monthly</SelectItem>
                  <SelectItem value="hourly">Hourly</SelectItem>
                  <SelectItem value="daily">Daily</SelectItem>
                  <SelectItem value="per_occurrence">Per Occurrence</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="col-span-2">
              <label className="text-xs font-medium text-gray-600 mb-1 block">Pay Trigger</label>
              <Select value={form.defaultPaymentTrigger || ''} onValueChange={v => setForm({ ...form, defaultPaymentTrigger: v })}>
                <SelectTrigger className="h-9 text-sm"><SelectValue placeholder="Optional" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="scheduled">Scheduled</SelectItem>
                  <SelectItem value="timesheet_period">Per Timesheet</SelectItem>
                  <SelectItem value="event_triggered">Event</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          */}
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button onClick={handleSave} disabled={createMutation.isPending}>
              {createMutation.isPending ? 'Creating...' : 'Create Pay Item'}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
