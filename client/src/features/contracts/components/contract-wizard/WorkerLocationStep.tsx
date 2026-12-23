import { Building2, HelpCircle, InfoIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Popover, PopoverTrigger, PopoverContent } from "@/components/ui/popover";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { getEngagementTypeHelp } from "@/features/contracts/lib/contractWizardText";
import { CountryIntelPanel } from "@/features/countries/components/country-intel-panel";
import type { ContractWizardState } from "@/features/contracts/hooks/useContractWizard";
import { OnBehalfSection } from "./OnBehalfSection";
import { WorkerPicker } from "./WorkerPicker";

/** Step 1: worker, work location and engagement type. */
export function WorkerLocationStep({ wizard }: { wizard: ContractWizardState }) {
  const {
    formData, setFormData, isSDPInternal, onBehalfProfileError, countries, sortedCountries,
    selectedCountry, engagementTypes, workers, setStep,
  } = wizard;

  return (
    <>
      {/* Contract Name */}
      <div className="mb-6">
        <Label htmlFor="contractName">Contract Name</Label>
        <Input
          id="contractName"
          value={formData.contractName}
          onChange={(e) => setFormData({ ...formData, contractName: e.target.value })}
          placeholder="e.g. Q1 2026 Engineering Engagement"
          data-testid="input-contract-name"
        />
      </div>

      {/* On-behalf section for SDP Internal users */}
      {isSDPInternal && (
        <OnBehalfSection wizard={wizard} />
      )}

      {/* Worker Selection */}
      <WorkerPicker wizard={wizard} />

      {/* Country Selection */}
      <div>
        <Label className="block text-sm font-medium text-secondary-700 mb-3">
          Work Location
        </Label>
        <RadioGroup
          value={formData.countryId}
          onValueChange={(value) => {
            const c = countries.find((x: any) => x.id === value);
            const newCurrency = c?.currency || formData.currency;
            setFormData({
              ...formData,
              countryId: value,
              currency: newCurrency,
              // If user hasn't manually changed customerCurrency away from the previous main currency,
              // keep them in sync so the client invoice defaults to the same currency as the contract.
              customerCurrency: (!formData.customerCurrency || formData.customerCurrency === formData.currency)
                ? newCurrency
                : formData.customerCurrency,
            });
          }}
          className="grid grid-cols-2 md:grid-cols-4 gap-3"
          data-testid="radiogroup-country"
        >
          {sortedCountries.map((country: any) => (
            <div key={country.id} className="flex flex-col items-center p-4 border border-secondary-300 rounded-lg">
              <RadioGroupItem value={country.id} id={`country-${country.id}`} className="mb-2" />
              <Label htmlFor={`country-${country.id}`} className="text-center cursor-pointer">
                <i className="fas fa-flag text-primary-500 mb-2 block"></i>
                <span className="text-sm font-medium text-secondary-900 block">{country.name}</span>
                <span className="text-xs text-secondary-600">{country.companyName}</span>
              </Label>
            </div>
          ))}
        </RadioGroup>
      </div>

      {/* Curated country intelligence — collapsed by default; the user
          expands it on demand. Key remount resets it on country change. */}
      <CountryIntelPanel
        key={formData.countryId}
        country={selectedCountry}
        employmentType={formData.employmentType}
        defaultOpen={false}
      />

      {/* Engagement Type */}
      <div>
        <Label className="flex items-center gap-2 text-sm font-medium text-secondary-700 mb-3">
          Engagement Type
          <Popover>
            <PopoverTrigger asChild>
              <Button variant="ghost" size="sm" className="p-1 h-auto">
                <HelpCircle className="h-4 w-4 text-secondary-500" />
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-80" align="start">
              <div className="space-y-3">
                <h4 className="font-semibold text-secondary-900">Engagement Types Guide</h4>
                <div className="space-y-2 text-sm">
                  <div><strong>Employee:</strong> Direct employment with full benefits, leave entitlements, and employer obligations.</div>
                  <div><strong>Contractor:</strong> Independent contractor relationship with business autonomy and responsibility for own taxes.</div>
                  <div><strong>Casual (AU/NZ):</strong> Flexible hours with 25% loading instead of leave benefits. No guaranteed hours.</div>
                  <div><strong>Zero-Hours (UK):</strong> No guaranteed work hours, called when needed. Controversial but legal arrangement.</div>
                  <div><strong>3rd Party Worker:</strong> Worker provided by another business entity for specific projects or services.</div>
                </div>
              </div>
            </PopoverContent>
          </Popover>
        </Label>
        <RadioGroup
          value={formData.employmentType}
          onValueChange={(value) => setFormData({ ...formData, employmentType: value })}
          className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4"
        >
          {engagementTypes.map((type) => (
            <div key={type.value} className="relative flex items-start space-x-3 p-4 border border-secondary-300 rounded-lg hover:border-primary-300 transition-colors">
              <RadioGroupItem value={type.value} id={`${type.value}-type`} className="mt-1" />
              <div className="flex-1">
                <Label htmlFor={`${type.value}-type`} className="cursor-pointer">
                  <div className="font-medium text-secondary-900">{type.label}</div>
                  <div className="text-sm text-secondary-600 mt-1">{type.description}</div>
                </Label>
                <Popover>
                  <PopoverTrigger asChild>
                    <Button variant="ghost" size="sm" className="absolute top-2 right-2 p-1 h-auto opacity-60 hover:opacity-100">
                      <InfoIcon className="h-3 w-3" />
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-72" align="end">
                    <div className="space-y-2">
                      <h5 className="font-semibold text-secondary-900">{type.label}</h5>
                      <p className="text-sm text-secondary-700">{getEngagementTypeHelp(type.value, formData.countryId, countries)}</p>
                    </div>
                  </PopoverContent>
                </Popover>
              </div>
            </div>
          ))}
        </RadioGroup>
        {!formData.countryId && (
          <div className="text-sm text-secondary-500 mt-2">
            Please select a work location first to see available engagement types.
          </div>
        )}
      </div>

      {/* Contractor Compliance Question - only show if contractor is selected */}
      {formData.employmentType === 'contractor' && (
        <div className="bg-blue-50 border border-blue-200 rounded-lg p-6">
          <Label className="flex items-center gap-2 text-sm font-medium text-secondary-700 mb-3">
            Contractor Compliance Service
            <Popover>
              <PopoverTrigger asChild>
                <Button variant="ghost" size="sm" className="p-1 h-auto">
                  <HelpCircle className="h-4 w-4 text-secondary-500" />
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-80" align="start">
                <div className="space-y-3">
                  <h4 className="font-semibold text-secondary-900">What is a Contractor?</h4>
                  <div className="space-y-2 text-sm">
                    <div><strong>Legal Definition:</strong> An independent business entity that provides services under a commercial contract, not an employment relationship.</div>
                    <div><strong>Key Characteristics:</strong> Controls how work is done, uses own equipment, bears financial risk, can work for multiple clients, invoices for services.</div>
                    <div><strong>Compliance Service:</strong> SDP ensures the arrangement meets legal contractor requirements, reducing risk of reclassification as an employee.</div>
                  </div>
                </div>
              </PopoverContent>
            </Popover>
          </Label>
          <div className="space-y-4">
            <p className="text-sm text-secondary-600 mb-4">
              Do you want our fully compliant contractor service? This ensures the contractor relationship meets all legal requirements.
            </p>
            <RadioGroup
              value={formData.contractorCompliance ? 'yes' : 'no'}
              onValueChange={(value) => setFormData({ ...formData, contractorCompliance: value === 'yes' })}
              className="grid grid-cols-1 md:grid-cols-2 gap-4"
            >
              <div className="flex items-center space-x-3 p-4 border border-secondary-300 rounded-lg">
                <RadioGroupItem value="no" id="no-compliance" />
                <Label htmlFor="no-compliance" className="cursor-pointer flex-1">
                  <div className="font-medium text-secondary-900">Standard Contractor</div>
                  <div className="text-sm text-secondary-600">Basic contractor arrangement without compliance review</div>
                </Label>
              </div>
              <div className="flex items-center space-x-3 p-4 border border-blue-300 bg-blue-50 rounded-lg">
                <RadioGroupItem value="yes" id="yes-compliance" />
                <Label htmlFor="yes-compliance" className="cursor-pointer flex-1">
                  <div className="font-medium text-secondary-900">Contractor of Record Service</div>
                  <div className="text-sm text-secondary-600">Full compliance review and legal protection</div>
                </Label>
              </div>
            </RadioGroup>
          </div>
        </div>
      )}

      {/* 3rd Party Vendor Info Card — shown when a third_party_worker is selected */}
      {(() => {
        const selWorker = workers.find((w: any) => w.id === formData.workerId);
        if (selWorker && selWorker.workerType === 'third_party_worker' && selWorker.thirdPartyBusinessId) {
          return (
            <div className="mt-4 p-4 bg-amber-50 border border-amber-200 rounded-lg">
              <div className="flex items-center gap-2 mb-2">
                <Building2 className="h-4 w-4 text-amber-600" />
                <span className="text-sm font-semibold text-amber-800">3rd Party Vendor</span>
                <span className="text-xs text-amber-600 bg-amber-100 px-2 py-0.5 rounded-full">B2B Arrangement</span>
              </div>
              <p className="text-xs text-amber-700 mb-2">
                This worker is provided by an external vendor company. The vendor details below will be captured on the contract for payment and compliance purposes.
              </p>
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div>
                  <span className="text-amber-600 font-medium">Company:</span>
                  <span className="ml-1 text-amber-900">{selWorker.thirdPartyBusinessName || 'Unknown'}</span>
                </div>
                {selWorker.thirdPartyContactPerson && (
                  <div>
                    <span className="text-amber-600 font-medium">Contact:</span>
                    <span className="ml-1 text-amber-900">{selWorker.thirdPartyContactPerson}</span>
                  </div>
                )}
                {selWorker.thirdPartyEmail && (
                  <div className="col-span-2">
                    <span className="text-amber-600 font-medium">Email:</span>
                    <span className="ml-1 text-amber-900">{selWorker.thirdPartyEmail}</span>
                  </div>
                )}
              </div>
            </div>
          );
        }
        return null;
      })()}

      <div className="flex justify-end mt-6">
        <Button
          type="button"
          data-testid="button-continue-step1"
          onClick={() => setStep(2)}
          disabled={!formData.workerId || !formData.countryId || !!onBehalfProfileError}
          className="w-auto"
        >
          Continue to Client Details
        </Button>
      </div>
    </>
  );
}
