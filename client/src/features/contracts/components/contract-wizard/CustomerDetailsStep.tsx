import { HelpCircle, Building2, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Popover, PopoverTrigger, PopoverContent } from "@/components/ui/popover";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import type { ContractWizardState } from "@/features/contracts/hooks/useContractWizard";

/** Step 2: internal or customer work, and the host client. */
export function CustomerDetailsStep({ wizard }: { wizard: ContractWizardState }) {
  const {
    formData, setFormData, setShowCreateHostClient, customerBusinessOptions,
    showCreateHostClient, newHostClientName, setNewHostClientName, newHostClientContact,
    setNewHostClientContact, newHostClientEmail, setNewHostClientEmail, newHostClientSendLogin,
    setNewHostClientSendLogin, newHostClientAddress, setNewHostClientAddress,
    createHostClientMutation, workers, isSDPInternal, toast, setStep,
  } = wizard;

  return (
    <>
      {/* Customer Work Question */}
      <div>
        <Label className="flex items-center gap-2 text-sm font-medium text-secondary-700 mb-3">
          Work Arrangement
          <Popover>
            <PopoverTrigger asChild>
              <Button variant="ghost" size="sm" className="p-1 h-auto">
                <HelpCircle className="h-4 w-4 text-secondary-500" />
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-80" align="start">
              <div className="space-y-3">
                <h4 className="font-semibold text-secondary-900">Work Arrangement</h4>
                <div className="space-y-2 text-sm">
                  <div><strong>Internal Work:</strong> Worker provides services directly to your business for your own operations and projects.</div>
                  <div><strong>Customer Work:</strong> Worker provides services that you're delivering to one of your customers. This includes subcontracting, consulting, or project-based work for your customers.</div>
                </div>
              </div>
            </PopoverContent>
          </Popover>
        </Label>
        <RadioGroup
          value={formData.isForClient ? 'customer' : 'internal'}
          onValueChange={(value) => setFormData({ ...formData, isForClient: value === 'customer' })}
          className="grid grid-cols-1 md:grid-cols-2 gap-4"
        >
          <div className="flex items-center space-x-3 p-4 border border-secondary-300 rounded-lg">
            <RadioGroupItem value="internal" id="internal-work" />
            <Label htmlFor="internal-work" className="cursor-pointer flex-1">
              <div className="font-medium text-secondary-900">Internal Work</div>
              <div className="text-sm text-secondary-600">Worker provides services directly to your business</div>
            </Label>
          </div>
          <div className="flex items-center space-x-3 p-4 border border-secondary-300 rounded-lg">
            <RadioGroupItem value="customer" id="customer-work" />
            <Label htmlFor="customer-work" className="cursor-pointer flex-1">
              <div className="font-medium text-secondary-900 flex items-center gap-2">
                <Building2 className="h-4 w-4" />
                Customer Work
              </div>
              <div className="text-sm text-secondary-600">Worker provides services for one of your customers</div>
            </Label>
          </div>
        </RadioGroup>
      </div>

      {/* Customer Details - only show if customer work is selected */}
      {formData.isForClient && (
        <Card className="border-primary-200 bg-primary-50">
          <CardContent className="p-6">
            <h3 className="text-lg font-semibold text-secondary-900 mb-4 flex items-center gap-2">
              <Building2 className="h-5 w-5 text-primary-600" />
              Host Client Information
            </h3>
            <div className="space-y-4">
              <div>
                <Label htmlFor="customerBusinessId">Host Client *</Label>
                <Select
                  value={formData.customerBusinessId}
                  onValueChange={(value) => {
                    if (value === '__create_new__') {
                      // Clear any previously-selected host client so the auto-filled fields don't stick around
                      setFormData({
                        ...formData,
                        customerBusinessId: '',
                        clientName: '',
                        clientContactEmail: '',
                      });
                      setShowCreateHostClient(true);
                      return;
                    }
                    // Picking an existing host client — close the inline create form if it was open
                    setShowCreateHostClient(false);
                    const selectedBusiness = customerBusinessOptions.find((b: any) => b.id === value);
                    if (selectedBusiness) {
                      setFormData({
                        ...formData,
                        customerBusinessId: value,
                        clientName: selectedBusiness.name,
                        clientContactEmail: selectedBusiness.contactEmail || selectedBusiness.email || '',
                      });
                    }
                  }}
                >
                  <SelectTrigger className="bg-white">
                    <SelectValue placeholder="Select or create a host client" />
                  </SelectTrigger>
                  <SelectContent>
                    {customerBusinessOptions
                      .sort((a: any, b: any) => {
                        if (a.isHostClient !== b.isHostClient) return a.isHostClient ? 1 : -1;
                        return a.name.localeCompare(b.name);
                      })
                      .map((business: any) => (
                        <SelectItem key={business.id} value={business.id}>
                          <span className="flex items-center gap-2">
                            {business.name}
                            {business.isHostClient ? (
                              <span className="text-xs font-medium bg-amber-100 text-amber-700 px-1.5 py-0.5 rounded">Host Client</span>
                            ) : (
                              <span className="text-xs font-medium bg-blue-100 text-blue-700 px-1.5 py-0.5 rounded">Business</span>
                            )}
                          </span>
                        </SelectItem>
                      ))}
                    <SelectItem value="__create_new__">
                      <span className="flex items-center gap-2 text-primary-600 font-medium">
                        <Plus className="h-4 w-4" />
                        Add New Host Client
                      </span>
                    </SelectItem>
                  </SelectContent>
                </Select>
                <p className="text-sm text-secondary-500 mt-1">
                  Select an existing host client or create a new one for billing purposes.
                </p>
              </div>

              {/* Inline Create Host Client Form */}
              {showCreateHostClient && (
                <Card className="border-primary-300 bg-white">
                  <CardContent className="p-4">
                    <h4 className="text-sm font-semibold text-secondary-900 mb-3 flex items-center gap-2">
                      <Plus className="h-4 w-4 text-primary-600" />
                      New Host Client
                    </h4>
                    <div className="space-y-3">
                      <div>
                        <Label htmlFor="newHostClientName">Business Name *</Label>
                        <Input
                          id="newHostClientName"
                          value={newHostClientName}
                          onChange={(e) => setNewHostClientName(e.target.value)}
                          placeholder="e.g. CX Technology"
                          className="bg-white"
                        />
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        <div>
                          <Label htmlFor="newHostClientContact">Contact Name</Label>
                          <Input
                            id="newHostClientContact"
                            value={newHostClientContact}
                            onChange={(e) => setNewHostClientContact(e.target.value)}
                            placeholder="e.g. John Smith"
                            className="bg-white"
                          />
                        </div>
                        <div>
                          <Label htmlFor="newHostClientEmail">Contact Email</Label>
                          <Input
                            id="newHostClientEmail"
                            type="email"
                            value={newHostClientEmail}
                            onChange={(e) => setNewHostClientEmail(e.target.value)}
                            placeholder="e.g. billing@cxtech.com"
                            className="bg-white"
                          />
                        </div>
                      </div>
                      <div className="flex items-start gap-2">
                        <Checkbox
                          id="newHostClientSendLogin"
                          className="mt-0.5"
                          checked={newHostClientSendLogin && !!newHostClientEmail.trim()}
                          disabled={!newHostClientEmail.trim()}
                          onCheckedChange={(checked) => setNewHostClientSendLogin(checked === true)}
                          data-testid="checkbox-send-host-client-login"
                        />
                        <div>
                          <Label htmlFor="newHostClientSendLogin">Send login details to this host client</Label>
                          <p className="text-xs text-muted-foreground mt-1">
                            Creates a login and emails a temporary password to the contact email.
                          </p>
                        </div>
                      </div>
                      <div>
                        <Label htmlFor="newHostClientAddress">Address</Label>
                        <Textarea
                          id="newHostClientAddress"
                          value={newHostClientAddress}
                          onChange={(e: React.ChangeEvent<HTMLTextAreaElement>) => setNewHostClientAddress(e.target.value)}
                          placeholder="e.g. Level 5, 123 Smith Street, Sydney NSW 2000, Australia"
                          className="bg-white min-h-[60px]"
                        />
                        <p className="text-xs text-muted-foreground mt-1">
                          Shown on contracts and invoices issued to this host client.
                        </p>
                      </div>
                      <div className="flex gap-2 justify-end">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            setShowCreateHostClient(false);
                            setNewHostClientName('');
                            setNewHostClientEmail('');
                            setNewHostClientContact('');
                            setNewHostClientAddress('');
                            setNewHostClientSendLogin(false);
                          }}
                        >
                          Cancel
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          disabled={!newHostClientName.trim() || createHostClientMutation.isPending}
                          onClick={() => {
                            // SDP users must supply a parentBusinessId. Use the on-behalf business if set,
                            // otherwise fall back to the selected worker's business.
                            const selectedWorker = workers.find((w: any) => w.id === formData.workerId);
                            const parentBusinessId = isSDPInternal
                              ? (formData.selectedBusinessId || selectedWorker?.businessId)
                              : undefined;
                            if (isSDPInternal && !parentBusinessId) {
                              toast({
                                title: 'Select a worker first',
                                description: 'Pick the worker (or business when creating on-behalf) before adding a new host client.',
                                variant: 'destructive',
                              });
                              return;
                            }
                            createHostClientMutation.mutate({
                              name: newHostClientName.trim(),
                              contactEmail: newHostClientEmail.trim() || undefined,
                              contactName: newHostClientContact.trim() || undefined,
                              address: newHostClientAddress.trim() || undefined,
                              parentBusinessId,
                              sendLogin: newHostClientSendLogin && !!newHostClientEmail.trim(),
                            });
                          }}
                        >
                          {createHostClientMutation.isPending ? 'Creating...' : 'Create Host Client'}
                        </Button>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              )}
          
              {!showCreateHostClient && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <Label htmlFor="clientName">Host Client Name (Auto-filled)</Label>
                    <Input
                      id="clientName"
                      value={formData.clientName}
                      readOnly
                      placeholder="Select host client above"
                      className="bg-secondary-100"
                    />
                  </div>
                  <div>
                    <Label htmlFor="clientContactEmail">Contact Email (Auto-filled)</Label>
                    <Input
                      id="clientContactEmail"
                      type="email"
                      value={formData.clientContactEmail}
                      readOnly
                      placeholder="Select host client above"
                      className="bg-secondary-100"
                    />
                  </div>
                </div>
              )}
            </div>
          </CardContent>
        </Card>
      )}

      <div className="flex justify-between mt-6">
        <Button
          type="button"
          variant="outline"
          onClick={() => setStep(1)}
        >
          Back to Worker Selection
        </Button>
        <Button
          type="button"
          data-testid="button-continue-step2"
          onClick={() => setStep(3)}
          disabled={formData.isForClient && !formData.customerBusinessId}
        >
          Continue to Billing Setup
        </Button>
      </div>
    </>
  );
}
