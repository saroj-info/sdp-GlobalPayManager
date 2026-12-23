/** State, queries and saves of the invoices page, shared by its tabs. */
import { useState, useMemo } from "react";
import { useQueryClient, useQuery, useMutation } from "@tanstack/react-query";
import { usePageHeader } from "@/contexts/AuthenticatedLayoutContext";
import { type SdpInvoice, type Invoice } from "@/features/invoices/lib/invoicesPage";
import { useAuth } from "@/hooks/useAuth";
import { usePagination } from "@/hooks/usePagination";
import { apiRequest } from "@/lib/queryClient";

export function useInvoicesPage() {
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [selectedInvoiceForPayment, setSelectedInvoiceForPayment] = useState<SdpInvoice | null>(null);
  const [selectedInvoiceForDetails, setSelectedInvoiceForDetails] = useState<any | null>(null);
  const [selectedMarginPayment, setSelectedMarginPayment] = useState<any | null>(null);
  const [activeTab, setActiveTab] = useState("contractor");
  const [contractorViewMode, setContractorViewMode] = useState<'card' | 'list'>('card');
  const [contractorSortBy, setContractorSortBy] = useState<'date' | 'invoice_number' | 'contractor' | 'amount' | 'status'>('date');
  const [sdpViewMode, setSdpViewMode] = useState<'card' | 'list'>('card');
  const [sdpSortBy, setSdpSortBy] = useState<'date' | 'invoice_number' | 'country' | 'service' | 'amount' | 'status'>('date');
  const [clientViewMode, setClientViewMode] = useState<'card' | 'list'>('card');
  const queryClient = useQueryClient();
  const { user } = useAuth();

  // Contractor invoices (existing functionality)
  const { data: invoices = [], isLoading } = useQuery<Invoice[]>({
    queryKey: ["/api/invoices"],
  });

  // SDP invoices for business users
  const { data: sdpInvoices = [], isLoading: isSdpLoading } = useQuery<SdpInvoice[]>({
    queryKey: ["/api/business/sdp-invoices"],
    enabled: user?.userType === 'business_user',
  });

  // Detect whether the current user owns a host-client business (parentBusinessId set)
  const { data: myBusiness } = useQuery<any>({
    queryKey: ["/api/businesses/me"],
    enabled: user?.userType === 'business_user',
  });
  const isHostClientBusiness = !!myBusiness?.parentBusinessId;

  // Client invoices raised BY this business TO their host clients — not relevant for host-client users
  const { data: clientInvoices = [], isLoading: isClientInvoicesLoading } = useQuery<any[]>({
    queryKey: ["/api/client-invoices"],
    enabled: user?.userType === 'business_user' && !isHostClientBusiness,
  });

  // Margin payments owed to / paid to this business by SDP — sourced from the
  // customer_billing invoices SDP raised on their behalf.
  const { data: marginPayments = [], isLoading: isMarginPaymentsLoading } = useQuery<any[]>({
    queryKey: ["/api/margin-payments", myBusiness?.id],
    queryFn: async () => {
      const res = await apiRequest("GET", `/api/margin-payments?businessId=${myBusiness?.id}`);
      return res.json();
    },
    enabled: user?.userType === 'business_user' && !isHostClientBusiness && !!myBusiness?.id,
  });

  const { data: timesheets = [] } = useQuery({
    queryKey: ["/api/timesheets"],
    enabled: user?.userType === 'worker',
  });

  // Sort contractor invoices based on selected sort option
  const sortedContractorInvoices = useMemo(() => {
    return [...invoices].sort((a, b) => {
      switch (contractorSortBy) {
        case 'date':
          return new Date(b.invoiceDate).getTime() - new Date(a.invoiceDate).getTime();
        case 'invoice_number':
          return a.invoiceNumber.localeCompare(b.invoiceNumber);
        case 'contractor':
          const aName = `${a.contractor.firstName} ${a.contractor.lastName}`;
          const bName = `${b.contractor.firstName} ${b.contractor.lastName}`;
          return aName.localeCompare(bName);
        case 'amount':
          return parseFloat(b.totalAmount) - parseFloat(a.totalAmount);
        case 'status':
          return a.status.localeCompare(b.status);
        default:
          return 0;
      }
    });
  }, [invoices, contractorSortBy]);

  // Sort SDP invoices based on selected sort option
  const sortedSdpInvoices = useMemo(() => {
    return [...sdpInvoices].sort((a, b) => {
      switch (sdpSortBy) {
        case 'date':
          return new Date(b.invoiceDate).getTime() - new Date(a.invoiceDate).getTime();
        case 'invoice_number':
          return a.invoiceNumber.localeCompare(b.invoiceNumber);
        case 'country':
          return a.fromCountryName.localeCompare(b.fromCountryName);
        case 'service':
          return a.serviceType.localeCompare(b.serviceType);
        case 'amount':
          return parseFloat(b.totalAmount) - parseFloat(a.totalAmount);
        case 'status':
          return a.status.localeCompare(b.status);
        default:
          return 0;
      }
    });
  }, [sdpInvoices, sdpSortBy]);

  // Client-side pagination for each tab. Each tab has its own page state so switching
  // tabs doesn't reset your position in the others.
  const INVOICES_PAGE_SIZE = 12;
  const contractorPagination = usePagination(sortedContractorInvoices, { pageSize: INVOICES_PAGE_SIZE });
  const sdpPagination = usePagination(sortedSdpInvoices, { pageSize: INVOICES_PAGE_SIZE });
  const clientPagination = usePagination(clientInvoices as any[], { pageSize: INVOICES_PAGE_SIZE });

  const updateStatusMutation = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: string }) => {
      await apiRequest("PATCH", `/api/invoices/${id}/status`, { status });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/invoices"] });
    },
  });

  const createFromTimesheetMutation = useMutation({
    mutationFn: async ({ timesheetId, data }: { timesheetId: string; data: any }) => {
      await apiRequest("POST", `/api/invoices/from-timesheet/${timesheetId}`, data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/invoices"] });
    },
  });

  const formatCurrency = (amount: string, currency: string) => {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: currency || "USD",
    }).format(parseFloat(amount));
  };

  const formatDate = (dateString: string | Date) => {
    return new Date(dateString).toLocaleDateString("en-US", {
      year: "numeric",
      month: "short",
      day: "numeric",
    });
  };

  const handleStatusUpdate = (invoiceId: string, newStatus: string) => {
    updateStatusMutation.mutate({ id: invoiceId, status: newStatus });
  };

  const handleCreateFromTimesheet = (timesheetId: string) => {
    createFromTimesheetMutation.mutate({ 
      timesheetId, 
      data: { 
        status: 'draft',
        currency: 'USD'
      } 
    });
  };

  const canUpdateStatus = user?.userType === 'business_user' || user?.userType === 'sdp_internal';
  const canCreateInvoices = user?.userType === 'worker' || user?.userType === 'business_user' || user?.userType === 'sdp_internal';

  const headerDescription = user?.userType === 'worker' 
    ? 'Manage your contractor invoices'
    : user?.userType === 'business_user'
    ? 'Review and manage all your invoices'
    : 'Monitor all contractor invoices across businesses';

  usePageHeader("Invoices", headerDescription);

  return {
    showCreateModal,
    setShowCreateModal,
    showPaymentModal,
    setShowPaymentModal,
    selectedInvoiceForPayment,
    setSelectedInvoiceForPayment,
    selectedInvoiceForDetails,
    setSelectedInvoiceForDetails,
    selectedMarginPayment,
    setSelectedMarginPayment,
    activeTab,
    setActiveTab,
    contractorViewMode,
    setContractorViewMode,
    contractorSortBy,
    setContractorSortBy,
    sdpViewMode,
    setSdpViewMode,
    sdpSortBy,
    setSdpSortBy,
    clientViewMode,
    setClientViewMode,
    queryClient,
    user,
    isLoading,
    isSdpLoading,
    isHostClientBusiness,
    clientInvoices,
    isClientInvoicesLoading,
    marginPayments,
    isMarginPaymentsLoading,
    sortedContractorInvoices,
    sortedSdpInvoices,
    INVOICES_PAGE_SIZE,
    contractorPagination,
    sdpPagination,
    clientPagination,
    updateStatusMutation,
    formatCurrency,
    formatDate,
    handleStatusUpdate,
    canUpdateStatus,
    canCreateInvoices,
  };
}

export type InvoicesPageState = ReturnType<typeof useInvoicesPage>;
