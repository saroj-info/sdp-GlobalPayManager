import { useState, useMemo } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Plus, DollarSign, ChevronUp, ChevronDown, Edit, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Loader } from "@/components/ui/loader";
import { NewPayItemDialog } from "@/features/contracts/components/contract-details/NewPayItemDialog";
import { useToast } from "@/hooks/use-toast";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { RemunerationLineForm } from "./RemunerationLineForm";

export function SdpRemunerationPanel({ contract }: { contract: any }) {
  const { toast } = useToast();
  const [isOpen, setIsOpen] = useState(false);
  const [editingLine, setEditingLine] = useState<any>(null);
  const [newLine, setNewLine] = useState<any>(null);
  const [newPayItemContext, setNewPayItemContext] = useState<{ onCreated: (item: any) => void } | null>(null);
  const contractId = contract.id;
  const isSalary = contract.rateType === 'annual';
  const ctcValue = parseFloat(contract.totalPackageValue || contract.rate || '0');

  const { data: remunLines = [], isLoading } = useQuery<any[]>({
    queryKey: ['/api/contracts', contractId, 'remuneration-lines'],
    queryFn: async () => {
      const res = await apiRequest('GET', `/api/contracts/${contractId}/remuneration-lines`);
      return res.json();
    },
    enabled: isOpen,
  });

  const { data: rateLines = [] } = useQuery<any[]>({
    queryKey: ['/api/contracts', contractId, 'rate-lines'],
    queryFn: async () => {
      const res = await apiRequest('GET', `/api/contracts/${contractId}/rate-lines`);
      return res.json();
    },
    enabled: isOpen,
  });

  const { data: payItems = [] } = useQuery<any[]>({
    queryKey: ['/api/pay-items', { countryId: contract.countryId || null }],
    queryFn: async () => {
      const url = contract.countryId
        ? `/api/pay-items?countryId=${encodeURIComponent(contract.countryId)}`
        : '/api/pay-items';
      const res = await apiRequest('GET', url);
      return res.json();
    },
    enabled: isOpen,
  });

  // Server already filters by country (own + global). Belt-and-braces drop inactive ones too.
  const visiblePayItems = useMemo(
    () => (payItems || []).filter((pi: any) => pi.isActive !== false),
    [payItems]
  );
  const payItemById = useMemo(() => {
    const m = new Map<string, any>();
    for (const pi of payItems || []) m.set(pi.id, pi);
    return m;
  }, [payItems]);

  const refreshContractCaches = () => {
    queryClient.invalidateQueries({ queryKey: ['/api/contracts', contractId, 'remuneration-lines'] });
    // Also refresh the parent contracts list so the card's remunerationLines preview updates
    queryClient.invalidateQueries({ queryKey: ['/api/contracts'] });
    queryClient.invalidateQueries({ queryKey: ['/api/contracts/business'] });
  };

  const saveMutation = useMutation({
    mutationFn: async (line: any) => {
      if (line.id) {
        const res = await apiRequest('PATCH', `/api/contracts/${contractId}/remuneration-lines/${line.id}`, line);
        return res.json();
      }
      const res = await apiRequest('POST', `/api/contracts/${contractId}/remuneration-lines`, line);
      return res.json();
    },
    onSuccess: () => {
      refreshContractCaches();
      setEditingLine(null);
      setNewLine(null);
      toast({ title: "Saved", description: "Remuneration line saved." });
    },
    onError: (e: any) => toast({ title: "Error", description: e.message, variant: "destructive" }),
  });

  const deleteMutation = useMutation({
    mutationFn: async (lineId: string) => {
      await apiRequest('DELETE', `/api/contracts/${contractId}/remuneration-lines/${lineId}`);
    },
    onSuccess: () => {
      refreshContractCaches();
      toast({ title: "Deleted", description: "Remuneration line removed." });
    },
    onError: (e: any) => toast({ title: "Error", description: e.message, variant: "destructive" }),
  });

  const autoPopulate = async () => {
    if (isSalary) return;
    if (contract.rateStructure === 'multiple' && rateLines.length > 0) {
      for (const rl of rateLines) {
        await saveMutation.mutateAsync({
          type: 'base_salary',
          description: rl.projectName || 'Base Rate',
          amount: rl.rate,
          frequency: contract.rateType || 'hourly',
          paymentTrigger: 'timesheet_period',
        });
      }
    } else {
      await saveMutation.mutateAsync({
        type: 'base_salary',
        description: contract.rateType === 'hourly' ? 'Base Hourly Rate' : 'Base Daily Rate',
        amount: contract.rate,
        frequency: contract.rateType || 'hourly',
        paymentTrigger: 'timesheet_period',
      });
    }
  };

  const linesTotal = remunLines.reduce((sum: number, l: any) => sum + parseFloat(l.amount || '0'), 0);
  const ctcMatch = isSalary && Math.abs(linesTotal - ctcValue) < 0.01;
  const ctcMismatch = isSalary && remunLines.length > 0 && !ctcMatch;

  const typeLabels: Record<string, string> = { base_salary: 'Base Salary/Rate', allowance: 'Allowance', bonus: 'Bonus', commission: 'Commission', overtime: 'Overtime', other: 'Other' };
  const freqLabels: Record<string, string> = { annual: 'Annual', monthly: 'Monthly', hourly: 'Hourly', daily: 'Daily', per_occurrence: 'Per Occurrence' };
  const triggerLabels: Record<string, string> = { scheduled: 'Scheduled', timesheet_period: 'Per Timesheet', event_triggered: 'Event' };

  return (
    <div className="border border-green-200 rounded-lg overflow-hidden">
      <button
        className="w-full flex items-center justify-between p-3 bg-green-50 hover:bg-green-100 transition-colors text-left"
        onClick={() => setIsOpen(!isOpen)}
      >
        <div className="flex items-center gap-2">
          <DollarSign className="h-4 w-4 text-green-700" />
          <span className="font-semibold text-sm text-green-900">Remuneration Lines</span>
          <Badge variant="outline" className="text-xs text-green-700 border-green-300 bg-white">SDP Only</Badge>
          {isSalary && (
            <span className="text-xs text-green-700">CTC: {contract.currency} {contract.totalPackageValue || contract.rate}</span>
          )}
        </div>
        {isOpen ? <ChevronUp className="h-4 w-4 text-green-700" /> : <ChevronDown className="h-4 w-4 text-green-700" />}
      </button>

      {isOpen && (
        <div className="p-3 space-y-3 bg-white">
          {isSalary && (
            <div className="p-2 bg-amber-50 border border-amber-200 rounded text-xs text-amber-800">
              <strong>Total Package (CTC): {contract.currency} {(ctcValue).toLocaleString()}</strong>
              {remunLines.length > 0 && (
                <span className={`ml-2 font-medium ${ctcMatch ? 'text-green-700' : 'text-red-600'}`}>
                  Lines total: {contract.currency} {linesTotal.toLocaleString()} {ctcMatch ? 'Matches CTC' : `— ${(ctcValue - linesTotal).toLocaleString()} remaining`}
                </span>
              )}
            </div>
          )}
          {ctcMismatch && (
            <div className="p-2 bg-red-50 border border-red-200 rounded text-xs text-red-700 font-medium">
              Warning: Lines total {contract.currency} {linesTotal.toLocaleString()} — must equal CTC of {contract.currency} {ctcValue.toLocaleString()}
            </div>
          )}

          {isLoading ? (
            <Loader fullPage label="Loading remuneration lines" />
          ) : (
            <div className="space-y-2">
              {remunLines.map((line: any) => {
                const pi = line.payItemId ? payItemById.get(line.payItemId) : null;
                const displayName = pi?.name || line.description || 'Untitled';
                const legacyTypeLabel = line.type ? (typeLabels[line.type] || (line.type || '').replace(/_/g, ' ')) : null;
                return editingLine?.id === line.id ? (
                  <RemunerationLineForm contract={contract} isSalary={isSalary} payItems={visiblePayItems} payItemById={payItemById} isSaving={saveMutation.isPending} onNewPayItem={setNewPayItemContext} key={line.id} line={editingLine} onSave={l => saveMutation.mutate(l)} onCancel={() => setEditingLine(null)} />
                ) : (
                  <div key={line.id} className="flex items-center justify-between border border-gray-200 rounded-lg px-3 py-2">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-medium truncate">{displayName}</span>
                        {legacyTypeLabel && (
                          <Badge variant="outline" className="text-xs flex-shrink-0 capitalize">{legacyTypeLabel}</Badge>
                        )}
                      </div>
                      <div className="flex items-center gap-3 mt-0.5">
                        <span className="text-xs font-medium text-green-700">
                          {contract.currency} {parseFloat(line.amount || '0').toLocaleString()}
                        </span>
                      </div>
                    </div>
                    <div className="flex gap-1 flex-shrink-0 ml-2">
                      <Button size="sm" variant="ghost" className="h-7 w-7 p-0" onClick={() => setEditingLine(line)}><Edit className="h-3 w-3" /></Button>
                      <Button size="sm" variant="ghost" className="h-7 w-7 p-0 text-red-600 hover:text-red-700" onClick={() => deleteMutation.mutate(line.id)} disabled={deleteMutation.isPending}><Trash2 className="h-3 w-3" /></Button>
                    </div>
                  </div>
                );
              })}
              {newLine && (
                <RemunerationLineForm contract={contract} isSalary={isSalary} payItems={visiblePayItems} payItemById={payItemById} isSaving={saveMutation.isPending} onNewPayItem={setNewPayItemContext} line={newLine} onSave={l => saveMutation.mutate(l)} onCancel={() => setNewLine(null)} />
              )}
              {remunLines.length === 0 && !newLine && (
                <p className="text-center text-sm text-muted-foreground py-4">
                  No remuneration lines yet. {!isSalary && 'Use Auto-populate or add manually.'}
                </p>
              )}
            </div>
          )}

          <div className="flex gap-2">
            {!isSalary && !newLine && remunLines.length === 0 && (
              <Button size="sm" variant="outline" className="border-green-300 text-green-700 hover:bg-green-50" onClick={autoPopulate} disabled={saveMutation.isPending}>
                <Plus className="h-3 w-3 mr-1" />
                Auto-populate from Rate{contract.rateStructure === 'multiple' ? ' Lines' : ''}
              </Button>
            )}
            {!newLine && (
              <Button size="sm" variant="outline" className="border-green-300 text-green-700 hover:bg-green-50" onClick={() => setNewLine({ payItemId: '', amount: '', frequency: '', paymentTrigger: '' })}>
                <Plus className="h-3 w-3 mr-1" />
                Add Line
              </Button>
            )}
          </div>
        </div>
      )}

      {newPayItemContext && (
        <NewPayItemDialog
          open={!!newPayItemContext}
          defaultCountryId={contract.countryId}
          onOpenChange={(open) => { if (!open) setNewPayItemContext(null); }}
          onCreated={(item) => {
            newPayItemContext.onCreated(item);
            setNewPayItemContext(null);
          }}
        />
      )}
    </div>
  );
}
