import { Button } from "@/components/ui/button";
import { fmtDay } from "@/features/contracts/lib/contractsPage";

/** "Renewal of …" / "Renewed as …" rows under the key details of the contract summary. */
export function ContractLineageSection({ contract, findOnPage, onSelect }: {
  contract: any;
  findOnPage: (id: string) => any | undefined;
  onSelect: (row: any) => void;
}) {
  const renewedFrom = contract?.renewedFrom;
  const renewals: any[] = Array.isArray(contract?.renewals) ? contract.renewals : [];
  if (!renewedFrom && renewals.length === 0) return null;
  const row = (label: string, linked: any) => {
    const onPage = findOnPage(linked.id);
    return (
      <div key={`${label}-${linked.id}`} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2 text-sm" data-testid={`row-lineage-${linked.id}`}>
        <span>
          <span className="text-xs text-muted-foreground">{label}: </span>
          <span className="font-medium">{linked.contractName || linked.customRoleTitle || 'Contract'}</span>
          <span className="text-muted-foreground"> ({fmtDay(linked.startDate)} – {linked.endDate ? fmtDay(linked.endDate) : 'Ongoing'})</span>
        </span>
        {onPage ? (
          <Button type="button" variant="ghost" size="sm" onClick={() => onSelect(onPage)} data-testid={`button-lineage-view-${linked.id}`}>
            View
          </Button>
        ) : (
          <span className="text-xs text-muted-foreground">Not on this page</span>
        )}
      </div>
    );
  };
  return (
    <div className="border rounded-lg overflow-hidden divide-y" data-testid="section-contract-lineage">
      {renewedFrom && row('Renewal of', renewedFrom)}
      {renewals.map((r) => row('Renewed as', r))}
    </div>
  );
}
