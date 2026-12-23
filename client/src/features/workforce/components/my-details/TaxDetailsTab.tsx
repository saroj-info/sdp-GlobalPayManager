import { FileText, X, Edit, AlertTriangle, Save } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Form,
  FormField,
  FormItem,
  FormControl,
  FormLabel,
  FormDescription,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "@/components/ui/select";
import { TabsContent } from "@/components/ui/tabs";
import type { MyDetailsState } from "@/features/workforce/hooks/useMyDetails";

export function TaxDetailsTab({ page }: { page: MyDetailsState }) {
  const {
    editingSection, setEditingSection, taxDeclaration, taxForm, handleSaveSection,
    updateWorkerMutation,
  } = page;

  return (
    <TabsContent value="tax">
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <div>
            <CardTitle className="flex items-center gap-2">
              <FileText className="h-5 w-5" />
              Tax Details
            </CardTitle>
            <CardDescription>
              Tax file declaration and payroll information
            </CardDescription>
          </div>
          <Button
            variant={editingSection === 'tax' ? "destructive" : "outline"}
            size="sm"
            onClick={() => setEditingSection(editingSection === 'tax' ? null : 'tax')}
            data-testid="button-edit-tax"
          >
            {editingSection === 'tax' ? (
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
          {(() => {
            if (!taxDeclaration) {
              return (
                <Alert className="border-amber-200 bg-amber-50" data-testid="notice-tax-country">
                  <AlertTriangle className="h-4 w-4 text-amber-600" />
                  <AlertDescription className="text-amber-800 text-sm">
                    Set your country under Personal details to see the tax declaration that applies to you.
                  </AlertDescription>
                </Alert>
              );
            }
            return (
              <div className="space-y-6">
                {/* Tax Declaration Form Header */}
                <div className="bg-blue-50 p-4 rounded-lg border border-blue-200">
                  <h3 className="font-semibold text-blue-900 mb-2">{taxDeclaration.title}</h3>
                  <p className="text-sm text-blue-700">{taxDeclaration.description}</p>
                </div>
            
                <Form {...taxForm}>
                  <form className="space-y-4">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {taxDeclaration.fields.map((field, index) => {
                        if (field.type === 'checkbox') {
                          return (
                            <FormField
                              key={field.name}
                              control={taxForm.control}
                              name={field.name as any}
                              render={({ field: formField }) => (
                                <FormItem className="md:col-span-2 flex flex-row items-start space-x-3 space-y-0">
                                  <FormControl>
                                    <Checkbox
                                      checked={formField.value}
                                      onCheckedChange={formField.onChange}
                                      disabled={editingSection !== 'tax'}
                                      data-testid={`checkbox-${field.name}`}
                                    />
                                  </FormControl>
                                  <div className="space-y-1 leading-none">
                                    <FormLabel className="text-sm font-medium">
                                      {field.label}
                                    </FormLabel>
                                    {field.description && (
                                      <FormDescription>
                                        {field.description}
                                      </FormDescription>
                                    )}
                                  </div>
                                  <FormMessage />
                                </FormItem>
                              )}
                            />
                          );
                        }
                    
                        if (field.type === 'select') {
                          return (
                            <FormField
                              key={field.name}
                              control={taxForm.control}
                              name={field.name as any}
                              render={({ field: formField }) => (
                                <FormItem>
                                  <FormLabel>{field.label}</FormLabel>
                                  <Select 
                                    onValueChange={formField.onChange} 
                                    defaultValue={formField.value}
                                    disabled={editingSection !== 'tax'}
                                  >
                                    <FormControl>
                                      <SelectTrigger data-testid={`select-${field.name}`}>
                                        <SelectValue placeholder={`Select ${field.label.toLowerCase()}`} />
                                      </SelectTrigger>
                                    </FormControl>
                                    <SelectContent>
                                      {field.options?.map((option) => (
                                        <SelectItem key={option.value} value={option.value}>
                                          {option.label}
                                        </SelectItem>
                                      ))}
                                    </SelectContent>
                                  </Select>
                                  {field.description && (
                                    <FormDescription>
                                      {field.description}
                                    </FormDescription>
                                  )}
                                  <FormMessage />
                                </FormItem>
                              )}
                            />
                          );
                        }
                    
                        // Default to text/number input
                        return (
                          <FormField
                            key={field.name}
                            control={taxForm.control}
                            name={field.name as any}
                            render={({ field: formField }) => (
                              <FormItem>
                                <FormLabel>
                                  {field.label}
                                  {field.required && <span className="text-red-500 ml-1">*</span>}
                                </FormLabel>
                                <FormControl>
                                  <Input 
                                    {...formField}
                                    type={field.type === 'number' ? 'number' : 'text'}
                                    disabled={editingSection !== 'tax'}
                                    placeholder={field.placeholder}
                                    data-testid={`input-${field.name}`}
                                  />
                                </FormControl>
                                {field.description && (
                                  <FormDescription>
                                    {field.description}
                                  </FormDescription>
                                )}
                                <FormMessage />
                              </FormItem>
                            )}
                          />
                        );
                      })}
                    </div>

                    {editingSection === 'tax' && (
                      <div className="flex justify-end space-x-2 pt-4">
                        <Button
                          type="button"
                          variant="outline"
                          onClick={() => setEditingSection(null)}
                          data-testid="button-cancel-tax"
                        >
                          Cancel
                        </Button>
                        <Button
                          type="button"
                          onClick={() => handleSaveSection('tax')}
                          disabled={updateWorkerMutation.isPending || !taxForm.formState.isValid}
                          data-testid="button-save-tax"
                        >
                          <Save className="h-4 w-4 mr-1" />
                          {updateWorkerMutation.isPending ? 'Saving...' : 'Save Tax Declaration'}
                        </Button>
                      </div>
                    )}
                  </form>
                </Form>
              </div>
            );
          })()}
        </CardContent>
      </Card>
    </TabsContent>
  );
}
