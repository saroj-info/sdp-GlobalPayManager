import { Building, X, Edit, Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Form,
  FormField,
  FormItem,
  FormLabel,
  FormControl,
  FormMessage,
  FormDescription,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "@/components/ui/select";
import { TabsContent } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import type { MyDetailsState } from "@/features/workforce/hooks/useMyDetails";

export function BusinessDetailsTab({ page }: { page: MyDetailsState }) {
  const {
    editingSection, setEditingSection, businessForm, personalForm, businessIdFields,
    indirectTaxLabel, handleSaveSection, updateWorkerMutation,
  } = page;

  return (
    <TabsContent value="business">
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <div>
            <CardTitle className="flex items-center gap-2">
              <Building className="h-5 w-5" />
              Business Details
            </CardTitle>
            <CardDescription>
              Business registration and tax information for contractors
            </CardDescription>
          </div>
          <Button
            variant={editingSection === 'business' ? "destructive" : "outline"}
            size="sm"
            onClick={() => setEditingSection(editingSection === 'business' ? null : 'business')}
            data-testid="button-edit-business"
          >
            {editingSection === 'business' ? (
              <>
                <X className="h-4 w-4 mr-1" />
                Cancel
              </>
            ) : (
              <>
                <Edit className="h-4 w-4 mr-1" />
                Edit
              </>
            )}
          </Button>
        </CardHeader>
        <CardContent>
          <Form {...businessForm}>
            <form className="space-y-4">
              <FormField
                control={businessForm.control}
                name="businessStructure"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Business Structure</FormLabel>
                    <Select 
                      onValueChange={field.onChange} 
                      defaultValue={field.value}
                      disabled={editingSection !== 'business'}
                    >
                      <FormControl>
                        <SelectTrigger data-testid="select-business-structure">
                          <SelectValue placeholder="Select business structure" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value="sole_trader">Sole Trader</SelectItem>
                        <SelectItem value="company">Company</SelectItem>
                        <SelectItem value="partnership">Partnership</SelectItem>
                        <SelectItem value="trust">Trust</SelectItem>
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <FormField
                  control={businessForm.control}
                  name="businessName"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Business Name</FormLabel>
                      <FormControl>
                        <Input 
                          {...field} 
                          disabled={editingSection !== 'business'}
                          data-testid="input-business-name"
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={businessForm.control}
                  name="businessEmail"
                  render={({ field }) => (
                    <FormItem>
                      <div className="flex items-center justify-between">
                        <FormLabel>Business Email</FormLabel>
                        {editingSection === 'business' && (
                          <button
                            type="button"
                            className="text-xs text-primary hover:underline"
                            onClick={() => businessForm.setValue('businessEmail', personalForm.getValues('email') || '', { shouldValidate: true, shouldDirty: true })}
                            data-testid="button-same-email"
                          >
                            Same as personal
                          </button>
                        )}
                      </div>
                      <FormControl>
                        <Input
                          {...field}
                          type="email"
                          disabled={editingSection !== 'business'}
                          data-testid="input-business-email"
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                {businessIdFields.map((spec) => (
                  <FormField
                    key={spec.name}
                    control={businessForm.control}
                    name={spec.name as any}
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>{spec.label}</FormLabel>
                        <FormControl>
                          <Input 
                            {...field}
                            value={field.value ?? ''}
                            placeholder={spec.placeholder}
                            disabled={editingSection !== 'business'}
                            data-testid={`input-${spec.name}`}
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                ))}
              </div>

              <FormField
                control={businessForm.control}
                name="businessAddress"
                render={({ field }) => (
                  <FormItem>
                    <div className="flex items-center justify-between">
                      <FormLabel>Business Address</FormLabel>
                      {editingSection === 'business' && (
                        <button
                          type="button"
                          className="text-xs text-primary hover:underline"
                          onClick={() => {
                            const p = personalForm.getValues();
                            const parts = [p.streetAddress, p.suburb, p.state, p.postcode].filter(Boolean);
                            businessForm.setValue('businessAddress', parts.join(', '), { shouldValidate: true, shouldDirty: true });
                          }}
                          data-testid="button-same-address"
                        >
                          Same as personal
                        </button>
                      )}
                    </div>
                    <FormControl>
                      <Textarea
                        {...field}
                        disabled={editingSection !== 'business'}
                        data-testid="input-business-address"
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <div className="space-y-4">
                <FormField
                  control={businessForm.control}
                  name="gstRegistered"
                  render={({ field }) => (
                    <FormItem className="flex flex-row items-start space-x-3 space-y-0">
                      <FormControl>
                        <Checkbox
                          checked={field.value}
                          onCheckedChange={field.onChange}
                          disabled={editingSection !== 'business'}
                          data-testid="checkbox-gst-registered"
                        />
                      </FormControl>
                      <div className="space-y-1 leading-none">
                        <FormLabel>{indirectTaxLabel} Registered</FormLabel>
                        <FormDescription>
                          Check if your business is registered for {indirectTaxLabel}
                        </FormDescription>
                      </div>
                    </FormItem>
                  )}
                />

                {businessForm.watch('gstRegistered') && (
                  <FormField
                    control={businessForm.control}
                    name="gstNumber"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>{indirectTaxLabel} Number</FormLabel>
                        <FormControl>
                          <Input 
                            {...field} 
                            disabled={editingSection !== 'business'}
                            data-testid="input-gst-number"
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                )}
              </div>

              {editingSection === 'business' && (
                <div className="flex justify-end space-x-2">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setEditingSection(null)}
                    data-testid="button-cancel-business"
                  >
                    Cancel
                  </Button>
                  <Button
                    type="button"
                    onClick={() => handleSaveSection('business')}
                    disabled={updateWorkerMutation.isPending || !businessForm.formState.isValid}
                    data-testid="button-save-business"
                  >
                    <Save className="h-4 w-4 mr-1" />
                    {updateWorkerMutation.isPending ? 'Saving...' : 'Save Changes'}
                  </Button>
                </div>
              )}
            </form>
          </Form>
        </CardContent>
      </Card>
    </TabsContent>
  );
}
