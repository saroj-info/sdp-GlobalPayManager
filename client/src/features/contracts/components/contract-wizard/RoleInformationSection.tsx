import { HelpCircle, InfoIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Popover, PopoverTrigger, PopoverContent } from "@/components/ui/popover";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "@/components/ui/select";
import { getJobDescriptionSuggestion } from "@/features/contracts/lib/contractWizardText";
import type { ContractWizardState } from "@/features/contracts/hooks/useContractWizard";

/** Role title, description, template and dates. */
export function RoleInformationSection({ wizard }: { wizard: ContractWizardState }) {
  const {
    formData, setFormData, roleTitles, aiRoleSuggestEnabled, suggestRoleDescriptionMutation,
    templatesLoading, contractTemplates, countries,
  } = wizard;

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div>
          <Label htmlFor="roleTitle">Role Title</Label>
          <Select
            value={formData.roleTitleId}
            onValueChange={(value) => {
              if (value === 'custom') {
                setFormData({ ...formData, roleTitleId: value, customRoleTitle: '', roleDescription: '' });
              } else {
                const selectedRole = roleTitles.find((role: any) => role.id === value);
                setFormData({ 
                  ...formData, 
                  roleTitleId: value, 
                  customRoleTitle: '',
                  roleDescription: selectedRole?.description || getJobDescriptionSuggestion(selectedRole?.title || '')
                });
              }
            }}
          >
            <SelectTrigger>
              <SelectValue placeholder="Select role title..." />
            </SelectTrigger>
            <SelectContent>
              {roleTitles.filter((role: any) => role.id && role.id.trim() !== '').map((role: any) => (
                <SelectItem key={role.id} value={role.id}>
                  {role.title}
                </SelectItem>
              ))}
              <SelectItem value="custom">+ Add Custom Role</SelectItem>
            </SelectContent>
          </Select>
        </div>
          {formData.roleTitleId === 'custom' && (
          <div>
            <Label htmlFor="customRoleTitle">Custom Role Title</Label>
            <Input
              id="customRoleTitle"
              value={formData.customRoleTitle}
              onChange={(e) => {
                const title = e.target.value;
                setFormData({ 
                  ...formData, 
                  customRoleTitle: title,
                });
              }}
              placeholder="Enter custom role title"
            />
          </div>
        )}
      </div>

      {/* Role Description */}
      <div>
        <Label htmlFor="roleDescription" className="flex items-center gap-2">
          Role Description
          {formData.roleTitleId && formData.roleTitleId !== 'custom' && (
            <Button 
              type="button" 
              variant="ghost" 
              size="sm" 
              className="text-xs text-blue-600 hover:text-blue-800 p-1 h-auto"
              onClick={() => {
                const currentTitle = roleTitles.find((role: any) => role.id === formData.roleTitleId)?.title || '';
                setFormData({ ...formData, roleDescription: getJobDescriptionSuggestion(currentTitle) });
              }}
            >
              Use Suggested Description
            </Button>
          )}
          {formData.roleTitleId === 'custom' && formData.customRoleTitle.trim() !== '' && aiRoleSuggestEnabled && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="text-xs text-blue-600 hover:text-blue-800 p-1 h-auto"
              disabled={suggestRoleDescriptionMutation.isPending}
              onClick={() => suggestRoleDescriptionMutation.mutate(formData.customRoleTitle.trim())}
            >
              {suggestRoleDescriptionMutation.isPending ? "Suggesting…" : "Suggest with AI"}
            </Button>
          )}
        </Label>
        <textarea
          id="roleDescription"
          value={formData.roleDescription}
          onChange={(e) => setFormData({ ...formData, roleDescription: e.target.value })}
          placeholder={formData.roleTitleId === 'custom' 
            ? "Describe the responsibilities for this role…" 
            : "Describe the key responsibilities, duties, and requirements for this role..."}
          className="w-full min-h-[120px] p-3 border border-secondary-300 rounded-md resize-vertical"
          required
        />
      </div>

      {/* How the worker accepts the contract: generated + e-signed, or signed outside
          the platform and acknowledged from an emailed summary (no template). */}
      <div>
        <Label className="text-sm font-medium text-secondary-700 mb-2 block">How will the worker accept this contract?</Label>
        <RadioGroup
          value={formData.signingMode}
          onValueChange={(value) => setFormData({
            ...formData,
            signingMode: value,
            templateId: value === 'acknowledgment' ? '' : formData.templateId,
          })}
          className="grid grid-cols-1 md:grid-cols-2 gap-3"
          data-testid="radio-group-signing-mode"
        >
          <div className={`flex items-start space-x-3 p-3 border rounded-lg cursor-pointer ${formData.signingMode !== 'acknowledgment' ? 'border-primary-500 bg-primary-50' : 'border-secondary-300 bg-white'}`}>
            <RadioGroupItem value="electronic" id="signing-electronic" className="mt-0.5" data-testid="radio-signing-electronic" />
            <Label htmlFor="signing-electronic" className="cursor-pointer">
              <div className="font-medium text-secondary-900">Sign on the platform</div>
              <div className="text-xs text-secondary-500">Generate the contract from a template and email the worker a link to sign it electronically.</div>
            </Label>
          </div>
          <div className={`flex items-start space-x-3 p-3 border rounded-lg cursor-pointer ${formData.signingMode === 'acknowledgment' ? 'border-primary-500 bg-primary-50' : 'border-secondary-300 bg-white'}`}>
            <RadioGroupItem value="acknowledgment" id="signing-acknowledgment" className="mt-0.5" data-testid="radio-signing-acknowledgment" />
            <Label htmlFor="signing-acknowledgment" className="cursor-pointer">
              <div className="font-medium text-secondary-900">Signed outside the platform</div>
              <div className="text-xs text-secondary-500">The contract is already signed with the worker. Email them a summary of the key terms to acknowledge — no template needed.</div>
            </Label>
          </div>
        </RadioGroup>
      </div>

      {/* Contract Template Selection — only for contracts signed on the platform */}
      {formData.signingMode !== 'acknowledgment' ? (
      <div>
        <Label htmlFor="templateId" className="flex items-center gap-2">
          Contract Template
          <Popover>
            <PopoverTrigger asChild>
              <Button variant="ghost" size="sm" className="p-1 h-auto">
                <HelpCircle className="h-4 w-4 text-secondary-500" />
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-80" align="start">
              <div className="space-y-3">
                <h4 className="font-semibold text-secondary-900">Contract Templates</h4>
                <div className="space-y-2 text-sm">
                  <div><strong>Global Templates:</strong> Templates that can be used across all countries with standard terms.</div>
                  <div><strong>Country-Specific Templates:</strong> Templates tailored for specific country regulations and requirements.</div>
                  <div className="text-xs text-secondary-600">Templates are automatically filtered based on your selected country and employment type.</div>
                </div>
              </div>
            </PopoverContent>
          </Popover>
        </Label>
        <Select
          value={formData.templateId}
          onValueChange={(value) => setFormData({ ...formData, templateId: value })}
          disabled={!formData.countryId || !formData.employmentType || templatesLoading}
        >
          <SelectTrigger data-testid="select-template">
            <SelectValue placeholder={
              !formData.countryId || !formData.employmentType 
                ? "Select country and employment type first"
                : templatesLoading 
                ? "Loading templates..."
                : contractTemplates.length > 0 
                ? "Select contract template..."
                : "No templates available for this combination"
            } />
          </SelectTrigger>
          <SelectContent>
            {contractTemplates.map((template: any) => (
              <SelectItem 
                key={template.id} 
                value={template.id}
                data-testid={`template-option-${template.id}`}
              >
                <div className="flex items-center justify-between w-full">
                  <span>{template.name}</span>
                  <span className="text-xs text-secondary-500 ml-2">
                    {template.countryId ? `${template.country?.name}` : 'Global'}
                  </span>
                </div>
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {formData.countryId && formData.employmentType && contractTemplates.length === 0 && !templatesLoading && (
          <p className="text-sm text-amber-600 mt-1 flex items-center gap-1">
            <InfoIcon className="h-4 w-4" />
            No templates available for {formData.employmentType.replace(/_/g, ' ')} in {countries.find(c => c.id === formData.countryId)?.name}. 
            Contact your SDP administrator to add appropriate templates.
          </p>
        )}
      </div>

      ) : (
        <p className="text-sm text-secondary-600 rounded-md border border-secondary-200 bg-secondary-50 px-3 py-2" data-testid="text-signing-acknowledgment-note">
          No contract template is used. The worker will receive an email with a summary of these terms to acknowledge.
        </p>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div>
          <Label htmlFor="startDate">Start Date</Label>
          <Input
            id="startDate"
            type="date"
            value={formData.startDate}
            onChange={(e) => setFormData({ ...formData, startDate: e.target.value })}
            required
          />
        </div>
        {/* End Date - required for contract, casual, fixed term, and 3rd party */}
        {['contractor', 'casual', 'fixed_term', 'third_party_worker'].includes(formData.employmentType) && (
          <div>
            <Label htmlFor="endDate" className="flex items-center gap-2">
              End Date
              {formData.employmentType !== 'employee' && (
                <span className="text-xs text-red-600">*</span>
              )}
              <Popover>
                <PopoverTrigger asChild>
                  <Button variant="ghost" size="sm" className="p-1 h-auto">
                    <HelpCircle className="h-3 w-3 text-secondary-500" />
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-72" align="end">
                  <div className="space-y-2">
                    <h5 className="font-semibold text-secondary-900">End Date Required</h5>
                    <p className="text-sm text-secondary-700">
                      {formData.employmentType === 'contractor' && 'Contractor arrangements require defined project or engagement periods.'}
                      {formData.employmentType === 'casual' && 'Casual employment requires maximum engagement periods.'}
                      {formData.employmentType === 'fixed_term' && 'Fixed term contracts must have a specific end date by definition.'}
                      {formData.employmentType === 'third_party_worker' && 'Third party arrangements are typically project-based with defined timelines.'}
                    </p>
                  </div>
                </PopoverContent>
              </Popover>
            </Label>
            <Input
              id="endDate"
              type="date"
              value={formData.endDate}
              onChange={(e) => setFormData({ ...formData, endDate: e.target.value })}
              required={['contractor', 'casual', 'fixed_term', 'third_party_worker'].includes(formData.employmentType)}
            />
          </div>
        )}
      </div>
    </div>
  );
}
