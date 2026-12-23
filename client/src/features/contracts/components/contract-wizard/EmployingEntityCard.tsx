import { Building2 } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import type { ContractWizardState } from "@/features/contracts/hooks/useContractWizard";

/** Who employs the worker: SDP's entity or the business's own. */
export function EmployingEntityCard({ wizard }: { wizard: ContractWizardState }) {
  const {
    countryEntity, formData, isSDPInternal, selectedCountry, isOwnEntity, setFormData, countries,
  } = wizard;

  return (
    <Card className="bg-secondary-50 border border-secondary-200" data-testid="card-employing-entity">
      <CardContent className="p-4">
        <h4 className="font-medium text-secondary-900 mb-3 flex items-center gap-2">
          <Building2 className="h-4 w-4 text-secondary-600" />
          {countryEntity ? 'Employing entity' : 'SDP Entity'}
        </h4>
        {formData.countryId && countryEntity ? (
          <div className="space-y-3" data-testid="section-employing-entity">
            <p className="text-sm text-secondary-600">
              {isSDPInternal ? 'The business is' : 'Your business is'} approved to employ workers in {selectedCountry?.name || 'this country'}.
              Choose who employs the worker on this contract:
            </p>
            <RadioGroup
              value={isOwnEntity ? 'business_entity' : 'sdp'}
              onValueChange={(value) => {
                const own = value === 'business_entity';
                setFormData({
                  ...formData,
                  employerType: own ? 'business_entity' : 'sdp',
                  businessEntityId: own ? countryEntity.id : '',
                  // SDP cannot be billing agent for another company's employee.
                  ...(own && formData.billingMode === 'invoice_through_platform'
                    ? { billingMode: 'invoice_separately', invoiceCustomer: false }
                    : {}),
                });
              }}
              className="grid gap-2 sm:grid-cols-2"
              data-testid="radiogroup-employing-entity"
            >
              <label className="flex items-start gap-2 rounded border bg-white p-3 cursor-pointer">
                <RadioGroupItem value="sdp" id="employer-sdp" data-testid="radio-employer-sdp" className="mt-0.5" />
                <span className="text-sm">
                  <span className="font-medium block">SDP as employer (EOR)</span>
                  <span className="text-secondary-600">{selectedCountry?.companyName || `SDP ${selectedCountry?.name || 'Entity'}`}</span>
                </span>
              </label>
              <label className="flex items-start gap-2 rounded border bg-white p-3 cursor-pointer">
                <RadioGroupItem value="business_entity" id="employer-own" data-testid="radio-employer-own-entity" className="mt-0.5" />
                <span className="text-sm">
                  <span className="font-medium block">{isSDPInternal ? 'The business itself' : 'Your business'}</span>
                  <span className="text-secondary-600">{countryEntity.legalName}</span>
                </span>
              </label>
            </RadioGroup>
            {isOwnEntity ? (
              <p className="text-xs text-secondary-600" data-testid="text-own-entity-note">
                {isSDPInternal ? 'The business' : 'Your business'} employs the worker and runs payroll outside the platform.
                SDP Global Pay invoices its fees only, never the worker's pay.
              </p>
            ) : (
              <p className="text-xs text-secondary-500">The SDP entity will handle billing and compliance and be the billing entity on all invoices for this contract.</p>
            )}
          </div>
        ) : formData.countryId ? (
          (() => {
            const selectedCountryObj = countries.find((c: any) => c.id === formData.countryId);
            return (
              <div>
                <p className="text-sm text-secondary-600 mb-2">The SDP entity that will handle billing and compliance for this contract:</p>
                <div className="p-3 bg-white rounded border border-secondary-200 text-sm font-medium text-secondary-900">
                  {selectedCountryObj?.companyName || `SDP ${selectedCountryObj?.name || 'Entity'}`}
                </div>
                <p className="text-xs text-secondary-500 mt-1">The selected entity will be used as the billing entity on all invoices for this contract.</p>
                <input type="hidden" value={formData.countryId} onChange={() => {}} />
              </div>
            );
          })()
        ) : (
          <p className="text-sm text-secondary-400">Select a work location in step 1 to determine the SDP entity.</p>
        )}
      </CardContent>
    </Card>
  );
}
