import { CreditCard, X, Edit, PiggyBank, Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/card";
import { Form, FormField, FormItem, FormLabel, FormControl, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { TabsContent } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { getPensionHeading } from "@/features/workforce/lib/myDetailsCountryFields";
import { IBAN_COUNTRY_IDS } from "@/features/workforce/lib/myDetailsForms";
import type { MyDetailsState } from "@/features/workforce/hooks/useMyDetails";

export function BankDetailsTab({
  page,
  isContractor,
  isEmployee,
}: {
  page: MyDetailsState;
  isContractor: boolean;
  isEmployee: boolean;
}) {
  const {
    editingSection, setEditingSection, bankForm, countryId, pensionFields, handleSaveSection,
    updateWorkerMutation,
  } = page;

  return (
    <TabsContent value="bank">
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <div>
            <CardTitle className="flex items-center gap-2">
              <CreditCard className="h-5 w-5" />
              Banking Details
            </CardTitle>
            <CardDescription>
              {isContractor ? 'Business banking information' : 'Personal banking information for payroll'}
            </CardDescription>
          </div>
          <Button
            variant={editingSection === 'bank' ? "destructive" : "outline"}
            size="sm"
            onClick={() => setEditingSection(editingSection === 'bank' ? null : 'bank')}
            data-testid="button-edit-bank"
          >
            {editingSection === 'bank' ? (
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
          <Form {...bankForm}>
            <form className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <FormField
                  control={bankForm.control}
                  name="accountName"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Account Name</FormLabel>
                      <FormControl>
                        <Input 
                          {...field} 
                          disabled={editingSection !== 'bank'}
                          data-testid="input-account-name"
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={bankForm.control}
                  name="bankName"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Bank Name</FormLabel>
                      <FormControl>
                        <Input 
                          {...field} 
                          disabled={editingSection !== 'bank'}
                          data-testid="input-bank-name"
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                {countryId === 'au' && (
                  <FormField
                    control={bankForm.control}
                    name="bsb"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>BSB (Bank State Branch)</FormLabel>
                        <FormControl>
                          <Input 
                            {...field} 
                            disabled={editingSection !== 'bank'}
                            placeholder="123-456"
                            data-testid="input-bsb"
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                )}
                <FormField
                  control={bankForm.control}
                  name="accountNumber"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Account Number</FormLabel>
                      <FormControl>
                        <Input 
                          {...field} 
                          disabled={editingSection !== 'bank'}
                          data-testid="input-account-number"
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                {!!countryId && IBAN_COUNTRY_IDS.has(countryId) && (
                  <FormField
                    control={bankForm.control}
                    name="iban"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>IBAN</FormLabel>
                        <FormControl>
                          <Input 
                            {...field} 
                            disabled={editingSection !== 'bank'}
                            placeholder="International Bank Account Number"
                            data-testid="input-iban"
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                )}
                <FormField
                  control={bankForm.control}
                  name="swiftCode"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>SWIFT Code</FormLabel>
                      <FormControl>
                        <Input 
                          {...field} 
                          disabled={editingSection !== 'bank'}
                          placeholder="For international transfers"
                          data-testid="input-swift-code"
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>

              {/* Pension / retirement section (employees), by country */}
              {isEmployee && pensionFields.length > 0 && (
                <div className="border-t pt-6 mt-6" data-testid="section-pension">
                  <div className="flex items-center gap-2 mb-4">
                    <PiggyBank className="h-5 w-5 text-green-600" />
                    <h3 className="text-lg font-semibold">{getPensionHeading(countryId)}</h3>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {pensionFields.map((spec) => (
                      <FormField
                        key={spec.name}
                        control={bankForm.control}
                        name={spec.name as any}
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>{spec.label}</FormLabel>
                            <FormControl>
                              {spec.name === 'superFundAddress' ? (
                                <Textarea 
                                  {...field}
                                  value={field.value ?? ''}
                                  disabled={editingSection !== 'bank'}
                                  rows={3}
                                  placeholder={spec.placeholder}
                                  data-testid={`input-${spec.name}`}
                                />
                              ) : (
                                <Input 
                                  {...field}
                                  value={field.value ?? ''}
                                  disabled={editingSection !== 'bank'}
                                  placeholder={spec.placeholder}
                                  data-testid={`input-${spec.name}`}
                                />
                              )}
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                    ))}
                  </div>
                </div>
              )}

              {editingSection === 'bank' && (
                <div className="flex justify-end space-x-2">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setEditingSection(null)}
                    data-testid="button-cancel-bank"
                  >
                    Cancel
                  </Button>
                  <Button
                    type="button"
                    onClick={() => handleSaveSection('bank')}
                    disabled={updateWorkerMutation.isPending || !bankForm.formState.isValid}
                    data-testid="button-save-bank"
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
