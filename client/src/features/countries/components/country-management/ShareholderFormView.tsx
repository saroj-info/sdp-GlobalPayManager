import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient, useMutation } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Form, FormField, FormItem, FormLabel, FormControl, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/queryClient";

// Form Components for View Mode (with backend integration)
export const ShareholderFormView = ({ countryId, onSuccess, onCancel }: { 
  countryId: string; 
  onSuccess: () => void; 
  onCancel: () => void; 
}) => {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  
  const shareholderSchema = z.object({
    name: z.string().min(1, "Name is required"),
    email: z.string().email("Invalid email").optional().or(z.literal("")),
    phone: z.string().optional(),
    equity: z.string().optional(),
    address: z.string().optional()
  });

  const form = useForm({
    resolver: zodResolver(shareholderSchema),
    defaultValues: { name: "", email: "", phone: "", equity: "", address: "" }
  });

  const addShareholderMutation = useMutation({
    mutationFn: async (data: any) => {
      const response = await apiRequest('POST', `/api/admin/countries/${countryId}/parties`, {
        ...data,
        type: 'shareholder'
      });
      return response;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/admin/countries', countryId, 'parties'] });
      toast({
        title: "Success",
        description: "Shareholder added successfully",
      });
      onSuccess();
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message || "Failed to add shareholder",
        variant: "destructive",
      });
    }
  });

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit((data) => addShareholderMutation.mutate(data))} className="space-y-4">
        <FormField
          control={form.control}
          name="name"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Name *</FormLabel>
              <FormControl>
                <Input placeholder="Shareholder name" {...field} />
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
          name="equity"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Equity Percentage</FormLabel>
              <FormControl>
                <Input placeholder="25" {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <div className="flex justify-end space-x-2">
          <Button type="button" variant="outline" onClick={onCancel}>
            Cancel
          </Button>
          <Button type="submit" disabled={addShareholderMutation.isPending}>
            {addShareholderMutation.isPending ? "Adding..." : "Add Shareholder"}
          </Button>
        </div>
      </form>
    </Form>
  );
};
