/** State, queries and saves of the country management page. */
import { useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { usePageHeader } from "@/contexts/AuthenticatedLayoutContext";
import { type CountryFormData } from "@/features/countries/lib/countryForm";
import { useToast } from "@/hooks/use-toast";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { type Country, insertCountrySchema } from "@shared/schema";

export function useCountryManagement() {
  const { toast } = useToast();
  const [createDialogOpen, setCreateDialogOpen] = useState(false);
  const [editDialogOpen, setEditDialogOpen] = useState(false);
  const [viewDialogOpen, setViewDialogOpen] = useState(false);
  const [selectedCountry, setSelectedCountry] = useState<Country | null>(null);
  
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "inactive">("all");

  // Fetch current user to check permissions
  const { data: currentUser, isLoading: userLoading } = useQuery({
    queryKey: ["/api/auth/user"],
  });

  // Fetch all countries (for SDP admin and super admin users)
  const { data: countries = [], isLoading, error } = useQuery<Country[]>({
    queryKey: ["/api/admin/countries"],
    enabled: (currentUser as any)?.sdpRole === 'sdp_super_admin' || (currentUser as any)?.sdpRole === 'sdp_admin',
  });

  // Create country mutation
  const createCountryMutation = useMutation({
    mutationFn: (data: CountryFormData & { entities?: any }) => 
      apiRequest('POST', '/api/admin/countries', data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/admin/countries"] });
      setCreateDialogOpen(false);
      createForm.reset();
      toast({
        title: "Country created",
        description: "The country has been created successfully.",
      });
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message || "Failed to create country",
        variant: "destructive",
      });
    },
  });

  // Update country mutation
  const updateCountryMutation = useMutation({
    mutationFn: ({ id, data }: { id: string; data: Omit<CountryFormData, 'id'> }) =>
      apiRequest('PUT', `/api/admin/countries/${id}`, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/admin/countries"] });
      setEditDialogOpen(false);
      setSelectedCountry(null);
      toast({
        title: "Country updated",
        description: "The country has been updated successfully.",
      });
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message || "Failed to update country",
        variant: "destructive",
      });
    },
  });

  // Delete (deactivate) country mutation
  const deleteCountryMutation = useMutation({
    mutationFn: (id: string) =>
      apiRequest('DELETE', `/api/admin/countries/${id}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/admin/countries"] });
      toast({
        title: "Country deactivated",
        description: "The country has been deactivated successfully.",
      });
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message || "Failed to deactivate country",
        variant: "destructive",
      });
    },
  });

  // Activate country mutation
  const activateCountryMutation = useMutation({
    mutationFn: (id: string) =>
      apiRequest('PUT', `/api/admin/countries/${id}/activate`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/admin/countries"] });
      toast({
        title: "Country activated",
        description: "The country has been activated successfully.",
      });
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message || "Failed to activate country",
        variant: "destructive",
      });
    },
  });

  const createForm = useForm<CountryFormData>({
    resolver: zodResolver(insertCountrySchema),
    defaultValues: {
      id: "",
      name: "",
      code: "",
      currency: "",
      isActive: true,
      companyName: "",
      companyRegistrationNumber: "",
      legalEntityType: "company",
      streetAddress: "",
      city: "",
      stateProvince: "",
      postalCode: "",
      country: "",
      taxIdentificationNumber: "",
      vatGstRegistrationNumber: "",
      swiftBicCode: "",
      iban: "",
      phoneNumber: "",
      email: "",
      website: "",
      timezone: "",
      businessHours: "",
      invoiceFormat: "",
      bankName: "",
      bankAccountNumber: "",
      otherTaxDetails: "",
    },
  });

  const editForm = useForm<CountryFormData>({
    resolver: zodResolver(insertCountrySchema),
    defaultValues: {
      id: "",
      name: "",
      code: "",
      currency: "",
      isActive: true,
      companyName: "",
      companyRegistrationNumber: "",
      legalEntityType: "company",
      streetAddress: "",
      city: "",
      stateProvince: "",
      postalCode: "",
      country: "",
      taxIdentificationNumber: "",
      vatGstRegistrationNumber: "",
      swiftBicCode: "",
      iban: "",
      phoneNumber: "",
      email: "",
      website: "",
      timezone: "",
      businessHours: "",
      invoiceFormat: "",
      bankName: "",
      bankAccountNumber: "",
      otherTaxDetails: "",
    },
  });

  const onCreateSubmit = (data: CountryFormData) => {
    createCountryMutation.mutate(data);
  };

  const onEditSubmit = (data: CountryFormData) => {
    if (selectedCountry) {
      const { id, ...updateData } = data;
      updateCountryMutation.mutate({ id: selectedCountry.id, data: updateData });
    }
  };

  const openEditDialog = (country: Country) => {
    setSelectedCountry(country);
    editForm.reset({
      id: country.id,
      name: country.name || "",
      code: country.code || "",
      currency: country.currency || "",
      isActive: country.isActive,
      companyName: country.companyName || "",
      companyRegistrationNumber: country.companyRegistrationNumber || "",
      legalEntityType: country.legalEntityType || "company",
      streetAddress: country.streetAddress || "",
      city: country.city || "",
      stateProvince: country.stateProvince || "",
      postalCode: country.postalCode || "",
      country: country.country || "",
      taxIdentificationNumber: country.taxIdentificationNumber || "",
      vatGstRegistrationNumber: country.vatGstRegistrationNumber || "",
      swiftBicCode: country.swiftBicCode || "",
      iban: country.iban || "",
      phoneNumber: country.phoneNumber || "",
      email: country.email || "",
      website: country.website || "",
      timezone: country.timezone || "",
      businessHours: country.businessHours || "",
      invoiceFormat: country.invoiceFormat || "",
      bankName: country.bankName || "",
      bankAccountNumber: country.bankAccountNumber || "",
      otherTaxDetails: country.otherTaxDetails || "",
    });
    setEditDialogOpen(true);
  };

  const openViewDialog = (country: Country) => {
    setSelectedCountry(country);
    setViewDialogOpen(true);
  };

  const handleDeleteCountry = (countryId: string) => {
    if (confirm("Are you sure you want to deactivate this country? This action can be reversed.")) {
      deleteCountryMutation.mutate(countryId);
    }
  };

  const handleActivateCountry = (countryId: string) => {
    activateCountryMutation.mutate(countryId);
  };

  // Filter and sort countries based on search and status
  const filteredCountries = countries
    .filter((country: Country) => {
      const matchesSearch = 
        country.name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        country.companyName?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        country.code?.toLowerCase().includes(searchTerm.toLowerCase());
      
      const matchesStatus = 
        statusFilter === "all" ||
        (statusFilter === "active" && country.isActive) ||
        (statusFilter === "inactive" && !country.isActive);
      
      return matchesSearch && matchesStatus;
    })
    .sort((a, b) => (a.name || '').localeCompare(b.name || ''));

  const userSdpRole = (currentUser as any)?.sdpRole;

  usePageHeader("Country Management", "Manage countries and their SDP entity details for invoice generation and compliance");

  return {
    createDialogOpen,
    setCreateDialogOpen,
    editDialogOpen,
    setEditDialogOpen,
    viewDialogOpen,
    setViewDialogOpen,
    selectedCountry,
    searchTerm,
    setSearchTerm,
    statusFilter,
    setStatusFilter,
    userLoading,
    isLoading,
    error,
    createCountryMutation,
    updateCountryMutation,
    createForm,
    editForm,
    onCreateSubmit,
    onEditSubmit,
    openEditDialog,
    openViewDialog,
    handleDeleteCountry,
    handleActivateCountry,
    filteredCountries,
    userSdpRole,
  };
}

export type CountryManagementState = ReturnType<typeof useCountryManagement>;
