import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogTrigger,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Form, FormField, FormItem, FormLabel, FormControl, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { VariableHelper } from "@/features/settings/components/VariableHelper";
import { type Country } from "@/features/settings/lib/contractTemplateForm";
import type { AdminPageState } from "@/features/settings/hooks/useAdminPage";

/** Create or edit a contract template. */
export function ContractTemplateDialog({ page }: { page: AdminPageState }) {
  const {
    isTemplateDialogOpen, setIsTemplateDialogOpen, setEditingTemplate, form, editingTemplate,
    onSubmit, isLoadingCountries, countries, saveTemplateMutation,
  } = page;

  return (
    <Dialog open={isTemplateDialogOpen} onOpenChange={(open) => {
      setIsTemplateDialogOpen(open);
      if (!open) {
        setEditingTemplate(null);
        form.reset();
      }
    }}>
      <DialogTrigger asChild>
        <Button>
          <Plus className="mr-2 h-4 w-4" />
          Add Template
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-6xl max-h-[90vh] overflow-y-auto [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]">
        <DialogHeader className="pr-8">
          <DialogTitle>
            {editingTemplate ? "Edit Contract Template" : "Create New Contract Template"}
          </DialogTitle>
          <DialogDescription>
            {editingTemplate
              ? "Update the contract template details and content."
              : "Create a new contract template that can be assigned to countries and employment types."
            }
          </DialogDescription>
        </DialogHeader>

        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
              {/* Left Column: Form Fields */}
              <div className="lg:col-span-2 space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <FormField
                control={form.control}
                name="name"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Template Name</FormLabel>
                    <FormControl>
                      <Input placeholder="e.g., Australia Fixed Term Employment Contract" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="employmentType"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Employment Type</FormLabel>
                    <Select onValueChange={field.onChange} value={field.value || 'permanent'}>
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder="Select employment type" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value="contractor">Contractor</SelectItem>
                        <SelectItem value="permanent">Permanent</SelectItem>
                        <SelectItem value="fixed_term">Fixed Term</SelectItem>
                        <SelectItem value="casual">Casual Employee</SelectItem>
                        <SelectItem value="third_party_worker">3rd Party Business Worker</SelectItem>
                        <SelectItem value="zero_hours">Zero-Hours Contract</SelectItem>
                        <SelectItem value="at_will">At-Will Employment</SelectItem>
                        <SelectItem value="gig_worker">Gig Worker</SelectItem>
                        <SelectItem value="on_call">On-Call Employee</SelectItem>
                        <SelectItem value="seasonal">Seasonal Worker</SelectItem>
                        <SelectItem value="part_time">Part-Time Employee</SelectItem>
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            <FormField
              control={form.control}
              name="countryId"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Country</FormLabel>
                  <Select onValueChange={(value) => field.onChange(value === "global" ? null : value)} value={field.value === null ? "global" : field.value || "global"}>
                    <FormControl>
                      <SelectTrigger data-testid="select-country">
                        <SelectValue placeholder="Select country or global" />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      <SelectItem value="global">🌍 Global Template (All Countries)</SelectItem>
                      {isLoadingCountries ? (
                        <SelectItem value="loading" disabled>Loading countries...</SelectItem>
                      ) : (
                        countries?.map((country: Country) => (
                          <SelectItem key={country.id} value={country.id}>
                            {country.name}
                          </SelectItem>
                        ))
                      )}
                    </SelectContent>
                  </Select>
                  <p className="text-xs text-muted-foreground">
                    Global templates can be used across all countries. Country-specific templates are only available for that country.
                  </p>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="variables"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Template Variables</FormLabel>
                  <FormControl>
                    <Input 
                      placeholder="workerName,businessName,startDate,endDate,salaryAmount,currency" 
                      {...field} 
                    />
                  </FormControl>
                  <p className="text-xs text-muted-foreground">
                    Comma-separated list of variables that can be used in the template (e.g., workerName will be replaced with actual worker name)
                  </p>
                  <FormMessage />
                </FormItem>
              )}
            />

                <FormField
                  control={form.control}
                  name="template"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Contract Template Content</FormLabel>
                      <FormControl>
                        <Textarea 
                          className="min-h-[400px] font-mono text-sm"
                          placeholder={`EMPLOYMENT AGREEMENT

This Employment Agreement is entered into between {{businessName}} ("Company") and {{workerName}} ("Employee").

1. POSITION AND DUTIES
The Employee agrees to serve as {{contractTitle}} and to perform the duties and responsibilities as assigned.

2. TERM OF EMPLOYMENT
This agreement shall commence on {{startDate}} and ${editingTemplate?.employmentType === 'fixed_term' ? 'shall terminate on {{endDate}}' : 'shall continue until terminated'}.

3. COMPENSATION
The Employee shall receive compensation in the amount of {{currency}} {{salaryAmount}} per ${editingTemplate?.employmentType === 'contractor' ? 'hour/day' : 'annum'}.

4. TERMINATION
[Termination clauses specific to country and employment type]

Use variables from the helper panel on the right to customize your template.`}
                          {...field} 
                          data-testid="textarea-template-content"
                        />
                      </FormControl>
                      <p className="text-xs text-muted-foreground">
                        Use double curly braces for variables: {`{{variableName}}`}. Click variables from the helper panel to copy them.
                      </p>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
      
              {/* Right Column: Variable Helper */}
              <div className="lg:col-span-1">
                <VariableHelper 
                  onVariableSelect={(variable) => {
                    const currentValue = form.getValues('template');
                    const textarea = document.querySelector('[data-testid="textarea-template-content"]') as HTMLTextAreaElement;
                    if (textarea) {
                      const cursorPosition = textarea.selectionStart;
                      const newValue = currentValue.slice(0, cursorPosition) + variable + currentValue.slice(cursorPosition);
                      form.setValue('template', newValue);
                      // Set cursor position after the inserted variable
                      setTimeout(() => {
                        textarea.setSelectionRange(cursorPosition + variable.length, cursorPosition + variable.length);
                        textarea.focus();
                      }, 0);
                    }
                  }}
                />
              </div>
            </div>

            <div className="flex justify-end space-x-2 pt-4 lg:col-span-3">
              <Button 
                type="button" 
                variant="outline" 
                onClick={() => {
                  setIsTemplateDialogOpen(false);
                  setEditingTemplate(null);
                  form.reset();
                }}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={saveTemplateMutation.isPending}>
                {saveTemplateMutation.isPending 
                  ? (editingTemplate ? "Updating..." : "Creating...") 
                  : (editingTemplate ? "Update Template" : "Create Template")
                }
              </Button>
            </div>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
