import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient, useMutation } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Form, FormField, FormItem, FormLabel, FormControl, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/queryClient";

export const TaxAdvisorFormView = ({ countryId, onSuccess, onCancel }: { 
  countryId: string; 
  onSuccess: () => void; 
  onCancel: () => void; 
}) => {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  
  const taxAdvisorSchema = z.object({
    name: z.string().min(1, "Name is required"),
    email: z.string().email("Invalid email").optional().or(z.literal("")),
    phone: z.string().optional(),
    specialization: z.string().optional(),
    address: z.string().optional()
  });

  const form = useForm({
    resolver: zodResolver(taxAdvisorSchema),
    defaultValues: { name: "", email: "", phone: "", specialization: "", address: "" }
  });

  const addTaxAdvisorMutation = useMutation({
    mutationFn: async (data: any) => {
      const response = await apiRequest('POST', `/api/admin/countries/${countryId}/parties`, {
        ...data,
        type: 'tax_advisor',
        titleOrRole: data.specialization
      });
      return response;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/admin/countries', countryId, 'parties'] });
      toast({
        title: "Success",
        description: "Tax advisor added successfully",
      });
      onSuccess();
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message || "Failed to add tax advisor",
        variant: "destructive",
      });
    }
  });

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit((data) => addTaxAdvisorMutation.mutate(data))} className="space-y-4">
        <FormField
          control={form.control}
          name="name"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Name *</FormLabel>
              <FormControl>
                <Input placeholder="Tax advisor name" {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="email"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Email</FormLabel>
              <FormControl>
                <Input placeholder="email@example.com" {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="specialization"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Specialization</FormLabel>
              <FormControl>
                <Input placeholder="Corporate Tax" {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <div className="flex justify-end space-x-2">
          <Button type="button" variant="outline" onClick={onCancel}>
            Cancel
          </Button>
          <Button type="submit" disabled={addTaxAdvisorMutation.isPending}>
            {addTaxAdvisorMutation.isPending ? "Adding..." : "Add Tax Advisor"}
          </Button>
        </div>
      </form>
    </Form>
  );
};
