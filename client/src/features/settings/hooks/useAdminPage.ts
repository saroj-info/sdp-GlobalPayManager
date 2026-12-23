/** State, queries and saves of the admin page, shared by its tabs and dialogs. */
import { useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient, useQuery, useMutation } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { usePageHeader } from "@/contexts/AuthenticatedLayoutContext";
import {
  type ContractTemplate,
  type TemplateFormData,
  templateFormSchema,
} from "@/features/settings/lib/contractTemplateForm";
import { useToast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/queryClient";

export function useAdminPage() {
  usePageHeader("Administrator Dashboard", "Manage contract templates and system configuration");
  
  const [isTemplateDialogOpen, setIsTemplateDialogOpen] = useState(false);
  const [editingTemplate, setEditingTemplate] = useState<ContractTemplate | null>(null);
  const [isEmailTemplateDialogOpen, setIsEmailTemplateDialogOpen] = useState(false);
  const [editingEmailTemplate, setEditingEmailTemplate] = useState<any>(null);
  const [isEmailPreviewOpen, setIsEmailPreviewOpen] = useState(false);
  const [previewEmailHtml, setPreviewEmailHtml] = useState<string>('');
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const form = useForm<TemplateFormData>({
    resolver: zodResolver(templateFormSchema),
    defaultValues: {
      variables: "workerName,businessName,startDate,endDate,salaryAmount,currency",
      countryId: null, // Default to global template
    },
  });

  // Fetch contract templates
  const { data: templates, isLoading: isLoadingTemplates } = useQuery<any[]>({
    queryKey: ['/api/contract-templates'],
  });

  // Fetch countries
  const { data: countries, isLoading: isLoadingCountries } = useQuery<any[]>({
    queryKey: ['/api/countries'],
  });

  // Fetch email template definitions
  const { data: emailDefinitions, isLoading: isLoadingEmailDefinitions } = useQuery<any[]>({
    queryKey: ['/api/admin/email-template-definitions'],
  });

  // Create/Update template mutation
  const saveTemplateMutation = useMutation({
    mutationFn: (data: TemplateFormData) => {
      const url = editingTemplate 
        ? `/api/contract-templates/${editingTemplate.id}` 
        : '/api/contract-templates';
      const method = editingTemplate ? 'PUT' : 'POST';
      
      return apiRequest(method, url, data);
    },
    onSuccess: () => {
      toast({
        title: editingTemplate ? "Template Updated" : "Template Created",
        description: `Contract template has been ${editingTemplate ? 'updated' : 'created'} successfully.`,
      });
      queryClient.invalidateQueries({ queryKey: ['/api/contract-templates'] });
      setIsTemplateDialogOpen(false);
      setEditingTemplate(null);
      form.reset();
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message || `Failed to ${editingTemplate ? 'update' : 'create'} template`,
        variant: "destructive",
      });
    },
  });

  // Delete template mutation
  const deleteTemplateMutation = useMutation({
    mutationFn: (templateId: string) =>
      apiRequest('DELETE', `/api/contract-templates/${templateId}`),
    onSuccess: () => {
      toast({
        title: "Template Deleted",
        description: "Contract template has been deleted successfully.",
      });
      queryClient.invalidateQueries({ queryKey: ['/api/contract-templates'] });
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message || "Failed to delete template",
        variant: "destructive",
      });
    },
  });

  const onSubmit = (data: TemplateFormData) => {
    saveTemplateMutation.mutate(data);
  };

  const handleEdit = (template: ContractTemplate) => {
    setEditingTemplate(template);
    form.reset({
      name: template.name,
      employmentType: template.employmentType as any,
      countryId: template.countryId || null, // Handle null for global templates
      template: template.template,
      variables: template.variables || "workerName,businessName,startDate,endDate,salaryAmount,currency",
    });
    setIsTemplateDialogOpen(true);
  };

  const handleDelete = (templateId: string) => {
    if (confirm("Are you sure you want to delete this template?")) {
      deleteTemplateMutation.mutate(templateId);
    }
  };

  return {
    isTemplateDialogOpen,
    setIsTemplateDialogOpen,
    editingTemplate,
    setEditingTemplate,
    isEmailTemplateDialogOpen,
    setIsEmailTemplateDialogOpen,
    editingEmailTemplate,
    setEditingEmailTemplate,
    isEmailPreviewOpen,
    setIsEmailPreviewOpen,
    previewEmailHtml,
    setPreviewEmailHtml,
    toast,
    form,
    templates,
    isLoadingTemplates,
    countries,
    isLoadingCountries,
    emailDefinitions,
    isLoadingEmailDefinitions,
    saveTemplateMutation,
    onSubmit,
    handleEdit,
    handleDelete,
  };
}

export type AdminPageState = ReturnType<typeof useAdminPage>;
