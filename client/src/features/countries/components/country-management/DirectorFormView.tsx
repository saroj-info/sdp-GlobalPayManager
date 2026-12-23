import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient, useMutation } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Form, FormField, FormItem, FormLabel, FormControl, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/queryClient";

export const DirectorFormView = ({ countryId, onSuccess, onCancel }: { 
  countryId: string; 
  onSuccess: () => void; 
  onCancel: () => void; 
}) => {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  
  const directorSchema = z.object({
    name: z.string().min(1, "Name is required"),
    email: z.string().email("Invalid email").optional().or(z.literal("")),
    phone: z.string().optional(),
    role: z.string().optional(),
    address: z.string().optional()
  });

  const form = useForm({
    resolver: zodResolver(directorSchema),
    defaultValues: { name: "", email: "", phone: "", role: "", address: "" }
  });

  const addDirectorMutation = useMutation({
    mutationFn: async (data: any) => {
      const response = await apiRequest('POST', `/api/admin/countries/${countryId}/parties`, {
        ...data,
        type: 'director',
        titleOrRole: data.role
      });
      return response;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/admin/countries', countryId, 'parties'] });
      toast({
        title: "Success",
        description: "Director added successfully",
      });
      onSuccess();
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message || "Failed to add director",
        variant: "destructive",
      });
    }
  });

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit((data) => addDirectorMutation.mutate(data))} className="space-y-4">
        <FormField
          control={form.control}
          name="name"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Name *</FormLabel>
              <FormControl>
                <Input placeholder="Director name" {...field} />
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
          name="role"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Role/Title</FormLabel>
              <FormControl>
                <Input placeholder="Managing Director" {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <div className="flex justify-end space-x-2">
          <Button type="button" variant="outline" onClick={onCancel}>
            Cancel
          </Button>
          <Button type="submit" disabled={addDirectorMutation.isPending}>
            {addDirectorMutation.isPending ? "Adding..." : "Add Director"}
          </Button>
        </div>
      </form>
    </Form>
  );
};
