import { Building2, AlertTriangle } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectGroup,
  SelectLabel,
  SelectItem,
} from "@/components/ui/select";
import type { ContractWizardState } from "@/features/contracts/hooks/useContractWizard";

/** SDP only: create the contract for a business. */
export function OnBehalfSection({ wizard }: { wizard: ContractWizardState }) {
  const { formData, setFormData, businessesLoading, businesses, onBehalfProfileError } = wizard;

  return (
    <div className="mb-6 rounded-xl border border-secondary-200 bg-white shadow-sm overflow-hidden">
      <label
        htmlFor="contractOnBehalf"
        className="flex items-start gap-3 p-4 cursor-pointer hover:bg-secondary-50 transition-colors"
      >
        <div className="flex items-center justify-center h-9 w-9 rounded-lg bg-primary-50 text-primary-600 flex-shrink-0">
          <Building2 className="h-4 w-4" />
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-3">
            <span className="text-sm font-semibold text-secondary-900">
              Creating contract on behalf of a business
            </span>
            <Checkbox
              id="contractOnBehalf"
              checked={formData.onBehalf}
              onCheckedChange={(checked) => {
                setFormData({
                  ...formData,
                  onBehalf: !!checked,
                  selectedBusinessId: !!checked ? formData.selectedBusinessId : ''
                });
              }}
              data-testid="checkbox-onbehalf-contract"
              className="ml-auto"
            />
          </div>
          <p className="text-xs text-secondary-500 mt-0.5">
            {formData.onBehalf
              ? "The contract is between the customer business and the worker."
              : "Off — the contract is between SDP and the worker directly."}
          </p>
        </div>
      </label>

      {formData.onBehalf && (
        <div className="border-t border-secondary-200 bg-secondary-50/50 p-4">
          <Label htmlFor="selectedBusinessContract" className="text-xs font-semibold uppercase tracking-wide text-secondary-600">
            Business <span className="text-red-500 normal-case">*</span>
          </Label>
          <Select
            value={formData.selectedBusinessId}
            onValueChange={(value) => setFormData({ ...formData, selectedBusinessId: value })}
            disabled={businessesLoading || !Array.isArray(businesses) || businesses.length === 0}
            data-testid="select-business-contract"
          >
            <SelectTrigger className="mt-1.5 bg-white">
              <SelectValue placeholder={
                businessesLoading
                  ? "Loading businesses..."
                  : !Array.isArray(businesses) || businesses.length === 0
                  ? "No businesses available"
                  : "Select a business"
              } />
            </SelectTrigger>
            <SelectContent>
              {(() => {
                const registered = (businesses || []).filter((b: any) => b.isRegistered !== false);
                const hostClients = (businesses || []).filter((b: any) => b.isRegistered === false);
                return (
                  <>
                    {registered.length > 0 && (
                      <SelectGroup>
                        <SelectLabel className="text-[11px] font-semibold uppercase tracking-wide text-blue-700 bg-blue-50 px-2 py-1">
                          Registered Businesses
                        </SelectLabel>
                        {registered.map((business: any) => (
                          <SelectItem key={business.id} value={business.id}>
                            <div className="flex items-center gap-2">
                              <span className="w-2 h-2 rounded-full bg-blue-500 flex-shrink-0" />
                              <span>{business.name}</span>
                            </div>
                          </SelectItem>
                        ))}
                      </SelectGroup>
                    )}
                    {hostClients.length > 0 && (
                      <SelectGroup>
                        <SelectLabel className="text-[11px] font-semibold uppercase tracking-wide text-amber-700 bg-amber-50 px-2 py-1">
                          Host Clients
                        </SelectLabel>
                        {hostClients.map((business: any) => (
                          <SelectItem key={business.id} value={business.id}>
                            <div className="flex items-center gap-2">
                              <span className="w-2 h-2 rounded-full bg-amber-500 flex-shrink-0" />
                              <span>{business.name}</span>
                              <span className="text-[10px] font-medium bg-amber-100 text-amber-700 px-1.5 py-0.5 rounded ml-1 uppercase tracking-wide">Host Client</span>
                            </div>
                          </SelectItem>
                        ))}
                      </SelectGroup>
                    )}
                  </>
                );
              })()}
            </SelectContent>
          </Select>
          {businessesLoading && (
            <p className="text-xs text-secondary-500 mt-2">Loading available businesses…</p>
          )}
          {!businessesLoading && formData.selectedBusinessId && (
            <p className="text-xs text-secondary-500 mt-2">
              Worker picker below will show this business's own workers plus any SDP-employed workers available to share.
            </p>
          )}
          {onBehalfProfileError && (
            <Alert className="mt-3 border-amber-200 bg-amber-50" data-testid="alert-onbehalf-profile-incomplete">
              <AlertTriangle className="h-4 w-4 text-amber-600" />
              <AlertDescription className="text-amber-800 text-sm">{onBehalfProfileError}</AlertDescription>
            </Alert>
          )}
        </div>
      )}
    </div>
  );
}
