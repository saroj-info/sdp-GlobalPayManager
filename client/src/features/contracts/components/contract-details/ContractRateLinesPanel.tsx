import { useQuery } from "@tanstack/react-query";
import { Badge } from "@/components/ui/badge";
import { Loader } from "@/components/ui/loader";
import { apiRequest } from "@/lib/queryClient";

// Read-only display of project rate lines on a multi-rate contract
export function ContractRateLinesPanel({ contractId, currency, rateType, billedRateLabel }: { contractId: string; currency?: string; rateType?: string; billedRateLabel?: string | null }) {
  const { data: rateLines = [], isLoading } = useQuery<any[]>({
    queryKey: ['/api/contracts', contractId, 'rate-lines'],
    queryFn: async () => {
      const res = await apiRequest('GET', `/api/contracts/${contractId}/rate-lines`);
      return res.json();
    },
    enabled: !!contractId,
  });

  if (isLoading) {
    return (
      <div className="p-4">
        <Loader fullPage size="sm" label="Loading project rate lines" />
      </div>
    );
  }
  if (!rateLines || rateLines.length === 0) {
    return <div className="text-xs text-muted-foreground p-3">No project rate lines defined.</div>;
  }

  const unit = rateType === 'daily' ? '/day' : rateType === 'hourly' ? '/hour' : '';
  return (
    <div className="divide-y divide-secondary-200/60">
      {rateLines.map((rl: any) => (
        <div key={rl.id} className="flex items-center justify-between gap-3 px-4 py-2.5">
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2">
              <span className="text-sm font-medium text-secondary-900 truncate">{rl.projectName || 'Standard Rate'}</span>
              {rl.isDefault && <Badge variant="outline" className="text-[10px] h-4 px-1.5">Default</Badge>}
              {rl.projectCode && <span className="text-[10px] text-muted-foreground">[{rl.projectCode}]</span>}
            </div>
            {rl.description && <div className="text-xs text-muted-foreground truncate">{rl.description}</div>}
          </div>
          <div className="text-right flex-shrink-0">
            <div className="text-sm font-semibold text-primary-700 tabular-nums">
              {rl.currency || currency} {parseFloat(rl.rate || '0').toFixed(2)}{unit}
            </div>
            {billedRateLabel && rl.clientRate && parseFloat(rl.clientRate) > 0 && (
              <div className="text-[11px] text-muted-foreground">
                {billedRateLabel}: {rl.currency || currency} {parseFloat(rl.clientRate).toFixed(2)}{unit}
              </div>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}
