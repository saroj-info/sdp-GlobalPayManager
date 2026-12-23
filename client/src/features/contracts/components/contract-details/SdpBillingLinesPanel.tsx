import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { DollarSign, ChevronUp, ChevronDown, Info, Edit, Trash2, Plus } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { BillingLineForm } from "./BillingLineForm";

export function SdpBillingLinesPanel({ contractId, isForClient }: { contractId: string; isForClient?: boolean }) {
  const { toast } = useToast();
  const [isOpen, setIsOpen] = useState(false);
  const [editingLine, setEditingLine] = useState<any>(null);
  const [newLine, setNewLine] = useState<any>(null);

  const { data: billingLines = [], isLoading } = useQuery<any[]>({
    queryKey: ['/api/contracts', contractId, 'billing-lines'],
    queryFn: async () => {
      const res = await apiRequest('GET', `/api/contracts/${contractId}/billing-lines`);
      return res.json();
    },
    enabled: isOpen,
  });

  // After any billing-line mutation, also invalidate the contracts list so the
  // billing-lines indicator on each card refreshes without a manual page reload.
  const invalidateBillingLineCaches = () => {
    queryClient.invalidateQueries({ queryKey: ['/api/contracts', contractId, 'billing-lines'] });
    queryClient.invalidateQueries({ queryKey: ['/api/contracts'] });
    queryClient.invalidateQueries({ queryKey: ['/api/contracts/business'] });
  };

  const saveMutation = useMutation({
    mutationFn: async (line: any) => {
      if (line.id) {
        const res = await apiRequest('PATCH', `/api/contracts/${contractId}/billing-lines/${line.id}`, line);
        return res.json();
      }
      const res = await apiRequest('POST', `/api/contracts/${contractId}/billing-lines`, line);
      return res.json();
    },
    onSuccess: () => {
      invalidateBillingLineCaches();
      setEditingLine(null);
      setNewLine(null);
      toast({ title: "Saved", description: "Billing line updated." });
    },
    onError: (e: any) => toast({ title: "Error", description: e.message, variant: "destructive" }),
  });

  const deleteMutation = useMutation({
    mutationFn: async (lineId: string) => {
      await apiRequest('DELETE', `/api/contracts/${contractId}/billing-lines/${lineId}`);
    },
    onSuccess: () => {
      invalidateBillingLineCaches();
      toast({ title: "Deleted", description: "Billing line removed." });
    },
    onError: (e: any) => toast({ title: "Error", description: e.message, variant: "destructive" }),
  });

  const defaultNewLine = () => ({
    description: '',
    lineType: 'percentage_of_pay',
    rate: '',
    amount: '',
    currency: 'USD',
    frequency: 'per_timesheet_period',
    paidBy: 'business',
    isActive: true,
    sortOrder: billingLines.length,
    notes: '',
  });

  return (
    <div className="border border-blue-200 rounded-lg overflow-hidden">
      <button
        className="w-full flex items-center justify-between p-3 bg-blue-50 hover:bg-blue-100 transition-colors text-left"
        onClick={() => setIsOpen(!isOpen)}
      >
        <div className="flex items-center gap-2">
          <DollarSign className="h-4 w-4 text-blue-600" />
          <span className="font-semibold text-sm text-blue-900">SDP Billing Lines</span>
          <Badge variant="outline" className="text-xs text-blue-700 border-blue-300 bg-white">SDP Only</Badge>
        </div>
        {isOpen ? <ChevronUp className="h-4 w-4 text-blue-600" /> : <ChevronDown className="h-4 w-4 text-blue-600" />}
      </button>

      {isOpen && (
        <div className="p-3 space-y-3 bg-white">
          <p className="text-xs text-muted-foreground flex items-start gap-1.5">
            <Info className="h-3 w-3 mt-0.5 flex-shrink-0" />
            These billing components make up the SDP invoice to the business. They are never visible to the business.
          </p>

          {isLoading ? (
            <div className="text-sm text-muted-foreground py-2">Loading billing lines...</div>
          ) : (
            <div className="space-y-2">
              {billingLines.map((line: any) => (
                editingLine?.id === line.id ? (
                  <BillingLineForm isForClient={isForClient} isSaving={saveMutation.isPending} key={line.id} line={editingLine} onSave={l => saveMutation.mutate(l)} onCancel={() => setEditingLine(null)} />
                ) : (
                  <div key={line.id} className="flex items-center justify-between border border-gray-200 rounded-lg px-3 py-2">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm font-medium truncate">{line.description}</span>
                        <Badge variant={line.isActive ? 'default' : 'secondary'} className="text-xs flex-shrink-0">
                          {line.isActive ? 'Active' : 'Off'}
                        </Badge>
                        {line.paidBy === 'host_client' && (
                          <Badge variant="outline" className="text-[10px] flex-shrink-0 border-emerald-300 text-emerald-700 bg-emerald-50">
                            Host Client
                          </Badge>
                        )}
                      </div>
                      <div className="flex items-center gap-3 mt-0.5">
                        <span className="text-xs text-muted-foreground">
                          {line.lineType === 'percentage_of_pay' ? '% of Pay' : line.lineType === 'fixed_amount' ? 'Fixed Amount' : 'Fixed %'}
                        </span>
                        <span className="text-xs font-medium text-blue-700">
                          {line.lineType === 'fixed_amount' ? `${line.currency} ${parseFloat(line.rate || line.amount || '0').toFixed(2)}` : `${parseFloat(line.rate || '0').toFixed(1)}%`}
                        </span>
                        <span className="text-xs text-muted-foreground">
                          {line.frequency === 'per_timesheet_period' ? 'Per Period' : line.frequency === 'monthly' ? 'Monthly' : 'Annual'}
                        </span>
                      </div>
                    </div>
                    <div className="flex gap-1 flex-shrink-0 ml-2">
                      <Button size="sm" variant="ghost" className="h-7 w-7 p-0" onClick={() => setEditingLine(line)}>
                        <Edit className="h-3 w-3" />
                      </Button>
                      <Button size="sm" variant="ghost" className="h-7 w-7 p-0 text-red-500 hover:text-red-700" onClick={() => deleteMutation.mutate(line.id)} disabled={deleteMutation.isPending}>
                        <Trash2 className="h-3 w-3" />
                      </Button>
                    </div>
                  </div>
                )
              ))}
              {newLine && (
                <BillingLineForm isForClient={isForClient} isSaving={saveMutation.isPending} line={newLine} onSave={l => saveMutation.mutate(l)} onCancel={() => setNewLine(null)} />
              )}
              {billingLines.length === 0 && !newLine && (
                <p className="text-center text-sm text-muted-foreground py-4">
                  No billing lines yet. Add one below.
                </p>
              )}
            </div>
          )}

          {!newLine && (
            <Button size="sm" variant="outline" className="border-blue-300 text-blue-700 hover:bg-blue-50" onClick={() => setNewLine(defaultNewLine())}>
              <Plus className="h-3 w-3 mr-1" />
              Add Billing Line
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
