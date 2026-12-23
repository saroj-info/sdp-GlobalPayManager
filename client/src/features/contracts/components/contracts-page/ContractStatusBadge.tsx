import { CheckCircle, AlertCircle, Clock, X, FileText } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { getContractStatusVariant, getContractStatusLabel } from "@shared/contractHelpers";

export function ContractStatusBadge({ contract }: { contract: any }) {
  if (!contract) return null;
  
  // Use derived signature status if available, otherwise fall back to legacy status
  const derivedStatus = contract.derivedSignatureStatus || contract.status || 'draft';
  const termExpired = contract.termExpired;
  
  const icons: Record<string, any> = {
    signed: CheckCircle,
    pending: AlertCircle,
    expired: Clock,
    declined: X,
    draft: FileText,
  };

  const Icon = icons[derivedStatus] || FileText;
  const variant = getContractStatusVariant(derivedStatus);
  const label = getContractStatusLabel(derivedStatus, contract.signingMode);

  return (
    <div className="flex gap-2 flex-shrink-0">
      <Badge variant={variant} className="gap-1 whitespace-nowrap">
        <Icon className="h-3 w-3 flex-shrink-0" />
        {label}
      </Badge>
      {termExpired && (
        <Badge variant="destructive" className="gap-1 whitespace-nowrap">
          <AlertCircle className="h-3 w-3 flex-shrink-0" />
          Term Expired
        </Badge>
      )}
    </div>
  );
}
