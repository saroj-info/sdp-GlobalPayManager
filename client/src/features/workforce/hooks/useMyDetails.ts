/** Forms, queries and saves of the My Details page, shared by its tabs. */
import { useState, useEffect, useRef } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient, useQuery, useMutation } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { usePageHeader } from "@/contexts/AuthenticatedLayoutContext";
import {
  getContractorBusinessIdFields,
  getIndirectTaxLabel,
  getCountryPensionFields,
  getCountryTaxDeclaration,
  type TaxFieldSpec,
  buildTaxSchema,
} from "@/features/workforce/lib/myDetailsCountryFields";
import {
  type PersonalDetailsData,
  type BusinessStructureData,
  type BankDetailsData,
  type TaxDetailsData,
} from "@/features/workforce/lib/myDetailsForms";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/hooks/useAuth";
import { apiRequest } from "@/lib/queryClient";
import { Worker, personalDetailsSchema, businessStructureSchema, bankDetailsSchema } from "@shared/schema";

export function useMyDetails() {
  usePageHeader("My Details", "Manage your personal information, business structure, bank details, and tax information");
  
  const [editingSection, setEditingSection] = useState<string | null>(null);
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { user, isAuthenticated, isLoading } = useAuth();

  // Redirect if not a worker
  useEffect(() => {
    if (!isLoading && isAuthenticated && (user as any)?.userType !== 'worker') {
      window.location.href = '/';
      return;
    }
  }, [isAuthenticated, isLoading, user]);

  // Fetch worker profile
  const { data: workerProfile, isLoading: profileLoading } = useQuery<Worker>({
    queryKey: ["/api/workers/profile"],
    enabled: isAuthenticated && (user as any)?.userType === 'worker',
  });

  const { data: countries = [] } = useQuery<Array<{ id: string; name: string; code: string; currency: string }>>({
    queryKey: ["/api/countries"],
  });

  // The worker's own country (`workers.countryId`, set by the business on
  // Add Worker or by the worker on the Personal tab) decides which business,
  // bank and tax fields are shown. No country → no country-specific block,
  // never an Australian default.
  const countryId: string | null = workerProfile?.countryId || null;
  const country = countries.find((c) => c.id === countryId) || null;
  const businessIdFields = getContractorBusinessIdFields(countryId);
  const indirectTaxLabel = getIndirectTaxLabel(countryId);
  const pensionFields = countryId ? getCountryPensionFields(countryId) : [];
  const taxDeclaration = countryId ? getCountryTaxDeclaration(countryId) : null;
  const taxFieldsRef = useRef<TaxFieldSpec[]>([]);
  taxFieldsRef.current = (taxDeclaration?.fields ?? []) as TaxFieldSpec[];

  const personalForm = useForm<PersonalDetailsData>({
    resolver: zodResolver(personalDetailsSchema),
    mode: "onChange",
    defaultValues: {
      firstName: '',
      lastName: '',
      email: '',
      phoneNumber: '',
      dateOfBirth: '',
      streetAddress: '',
      suburb: '',
      state: '',
      postcode: '',
      countryId: '',
    }
  });

  const businessForm = useForm<BusinessStructureData>({
    resolver: zodResolver(businessStructureSchema),
    mode: "onChange",
    defaultValues: {
      businessStructure: 'sole_trader',
      businessName: '',
      businessAddress: '',
      businessPhone: '',
      businessEmail: '',
      abn: '',
      acn: '',
      irdNumber: '',
      ein: '',
      utrNumber: '',
      businessNumber: '',
      gstRegistered: false,
      gstNumber: '',
    }
  });

  const bankForm = useForm<BankDetailsData>({
    resolver: zodResolver(bankDetailsSchema),
    mode: "onChange",
    defaultValues: {
      accountName: '',
      bankName: '',
      bsb: '',
      accountNumber: '',
      iban: '',
      swiftCode: '',
      superFundName: '',
      superFundAbn: '',
      superMemberNumber: '',
      superFundAddress: '',
      kiwiSaverProvider: '',
      kiwiSaverNumber: '',
      plan401kProvider: '',
      plan401kNumber: '',
      pensionProvider: '',
      pensionNumber: '',
      cppNumber: '',
      qppNumber: '',
    }
  });

  const taxForm = useForm<TaxDetailsData>({
    // Reads the current country's fields on every validation (the form is
    // created once, the country can load or change later).
    resolver: (values, context, options) =>
      (zodResolver(buildTaxSchema(taxFieldsRef.current)) as any)(values, context, options),
    mode: "onChange",
    defaultValues: {
      taxFileNumber: '',
      abn: '',
      acn: '',
      gstRegistered: false,
      gstNumber: '',
      irdNumber: '',
      ssn: '',
      ein: '',
      niNumber: '',
      utrNumber: '',
      sin: '',
      businessNumber: '',
      taxFreeThreshold: false,
      studentLoan: false,
      seniorsTaxOffset: false,
      residencyStatus: '',
      taxCode: '',
      kiwiSaverMember: false,
      studentLoanDeduction: false,
      filingStatus: '',
      multipleJobs: false,
      dependents: 0,
      additionalWithholding: '',
      pensionContribution: false,
      basicPersonalAmount: false,
      spouseAmount: false,
      dependentAmount: 0,
      additionalDeductions: '',
    }
  });

  // Update forms when worker profile loads
  useEffect(() => {
    if (workerProfile) {
      personalForm.reset({
        firstName: workerProfile.firstName || '',
        lastName: workerProfile.lastName || '',
        email: workerProfile.email || '',
        phoneNumber: workerProfile.phoneNumber || '',
        dateOfBirth: workerProfile.dateOfBirth ? new Date(workerProfile.dateOfBirth).toISOString().split('T')[0] : '',
        streetAddress: workerProfile.streetAddress || '',
        suburb: workerProfile.suburb || '',
        state: workerProfile.state || '',
        postcode: workerProfile.postcode || '',
        countryId: workerProfile.countryId || '',
        emergencyContactName: workerProfile.emergencyContactName || '',
        emergencyContactRelationship: workerProfile.emergencyContactRelationship || '',
        emergencyContactPhone: workerProfile.emergencyContactPhone || '',
        emergencyContactEmail: workerProfile.emergencyContactEmail || '',
      });

      businessForm.reset({
        businessStructure: workerProfile.businessStructure || 'sole_trader',
        businessName: workerProfile.businessName || '',
        businessAddress: workerProfile.businessAddress || '',
        businessPhone: workerProfile.businessPhone || '',
        businessEmail: workerProfile.businessEmail || '',
        abn: workerProfile.abn || '',
        acn: workerProfile.acn || '',
        irdNumber: workerProfile.irdNumber || '',
        ein: workerProfile.ein || '',
        utrNumber: workerProfile.utrNumber || '',
        businessNumber: workerProfile.businessNumber || '',
        gstRegistered: workerProfile.gstRegistered || false,
        gstNumber: workerProfile.gstNumber || '',
      });

      bankForm.reset({
        accountName: workerProfile.accountName || '',
        bankName: workerProfile.bankName || '',
        bsb: workerProfile.bsb || '',
        accountNumber: workerProfile.accountNumber || '',
        iban: workerProfile.iban || '',
        swiftCode: workerProfile.swiftCode || '',
        superFundName: workerProfile.superFundName || '',
        superFundAbn: workerProfile.superFundAbn || '',
        superMemberNumber: workerProfile.superMemberNumber || '',
        superFundAddress: workerProfile.superFundAddress || '',
        kiwiSaverProvider: workerProfile.kiwiSaverProvider || '',
        kiwiSaverNumber: workerProfile.kiwiSaverNumber || '',
        plan401kProvider: workerProfile.plan401kProvider || '',
        plan401kNumber: workerProfile.plan401kNumber || '',
        pensionProvider: workerProfile.pensionProvider || '',
        pensionNumber: workerProfile.pensionNumber || '',
        cppNumber: workerProfile.cppNumber || '',
        qppNumber: workerProfile.qppNumber || '',
      });

      taxForm.reset({
        taxFileNumber: workerProfile.taxFileNumber || '',
        abn: workerProfile.abn || '',
        acn: workerProfile.acn || '',
        gstRegistered: workerProfile.gstRegistered || false,
        gstNumber: workerProfile.gstNumber || '',
        irdNumber: workerProfile.irdNumber || '',
        ssn: workerProfile.ssn || '',
        ein: workerProfile.ein || '',
        niNumber: workerProfile.niNumber || '',
        utrNumber: workerProfile.utrNumber || '',
        sin: workerProfile.sin || '',
        businessNumber: workerProfile.businessNumber || '',
      });
    }
  }, [workerProfile, personalForm, businessForm, bankForm, taxForm]);

  const updateWorkerMutation = useMutation({
    mutationFn: async (data: any) => {
      return await apiRequest('PATCH', `/api/workers/profile`, data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/workers/profile'] });
      setEditingSection(null);
      toast({
        title: "Success",
        description: "Details updated successfully.",
      });
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message || "Failed to update details.",
        variant: "destructive",
      });
    },
  });

  const handleSaveSection = async (section: string) => {
    let data: any = {};
    let isValid = false;

    switch (section) {
      case 'personal':
        isValid = await personalForm.trigger();
        if (!isValid) {
          toast({
            title: "Error",
            description: "Please fill in all required fields correctly.",
            variant: "destructive",
          });
          return;
        }
        data = personalForm.getValues();
        if (data.dateOfBirth) {
          data.dateOfBirth = new Date(data.dateOfBirth).toISOString();
        }
        data.personalDetailsCompleted = true;
        break;
      case 'business':
        isValid = await businessForm.trigger();
        if (!isValid) {
          toast({
            title: "Error",
            description: "Please fill in all required fields correctly.",
            variant: "destructive",
          });
          return;
        }
        {
          // Only the common fields plus this country's identifiers, so the
          // other countries' columns are not overwritten with "".
          const values = businessForm.getValues() as Record<string, any>;
          data = {
            businessStructure: values.businessStructure,
            businessName: values.businessName,
            businessAddress: values.businessAddress,
            businessPhone: values.businessPhone,
            businessEmail: values.businessEmail,
            gstRegistered: values.gstRegistered,
            gstNumber: values.gstNumber,
          };
          for (const f of businessIdFields) data[f.name] = values[f.name];
        }
        data.businessDetailsCompleted = true;
        break;
      case 'bank':
        isValid = await bankForm.trigger();
        if (!isValid) {
          toast({
            title: "Error",
            description: "Please fill in all required fields correctly.",
            variant: "destructive",
          });
          return;
        }
        data = bankForm.getValues();
        data.bankDetailsCompleted = true;
        break;
      case 'tax':
        isValid = await taxForm.trigger();
        if (!isValid) {
          toast({
            title: "Error",
            description: "Please fill in all required fields correctly.",
            variant: "destructive",
          });
          return;
        }
        {
          const values = taxForm.getValues() as Record<string, any>;
          data = {};
          for (const f of taxFieldsRef.current) data[f.name] = values[f.name];
        }
        break;
    }

    updateWorkerMutation.mutate(data);
  };

  return {
    editingSection,
    setEditingSection,
    user,
    isAuthenticated,
    isLoading,
    workerProfile,
    profileLoading,
    countries,
    countryId,
    country,
    businessIdFields,
    indirectTaxLabel,
    pensionFields,
    taxDeclaration,
    personalForm,
    businessForm,
    bankForm,
    taxForm,
    updateWorkerMutation,
    handleSaveSection,
  };
}

export type MyDetailsState = ReturnType<typeof useMyDetails>;
