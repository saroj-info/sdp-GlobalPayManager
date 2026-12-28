/** State, queries and saves of the contracts page, shared by its list, dialogs and details. */
import { useState, useEffect, useMemo } from "react";
import { useQuery, keepPreviousData, useMutation } from "@tanstack/react-query";
import { useLocation } from "wouter";
import { usePageHeader } from "@/contexts/AuthenticatedLayoutContext";
import { useMissingBusinessDetails } from "@/features/businesses/hooks/useBusinessProfile";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/hooks/useAuth";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { getSigningVocabulary } from "@shared/contractHelpers";
import { extractApiErrorMessage } from "@/lib/apiError";

export function useContractsPage() {
  const [showContractWizard, setShowContractWizard] = useState(false);
  const [showAiContractChat, setShowAiContractChat] = useState(false);
  // A business user cannot create a contract while business details are
  // missing: the create buttons open this dialog instead of the wizard or the
  // AI draft. Editing an existing contract is not blocked.
  const [showProfileRequired, setShowProfileRequired] = useState(false);
  const { isIncomplete: businessProfileIncomplete } = useMissingBusinessDetails();
  const openCreateWizard = () => {
    if (businessProfileIncomplete) setShowProfileRequired(true);
    else setShowContractWizard(true);
  };
  const openAiContractChat = () => {
    if (businessProfileIncomplete) setShowProfileRequired(true);
    else setShowAiContractChat(true);
  };
  // The list row is the source of truth: the snapshot only remembers which
  // contract is open, so the details modal shows fresh data after an edit,
  // extension or confirmation refetches the list (derived below as selectedContract).
  const [selectedContractSnapshot, setSelectedContract] = useState<any>(null);
  // Quick actions (triple-dot menu): which contract and which dialog is open.
  const [actionContract, setActionContract] = useState<any>(null);
  const [activeAction, setActiveAction] = useState<'confirm' | 'renew' | 'extend' | null>(null);
  // After a renewal: open the new contract's details once the refreshed list has it.
  const [pendingOpenContractId, setPendingOpenContractId] = useState<string | null>(null);
  // "Delete Contract" (details footer / hidden quick-actions menu): the contract the confirm dialog is for.
  const [deleteTarget, setDeleteTarget] = useState<any>(null);
  const [acknowledgeTarget, setAcknowledgeTarget] = useState<any>(null);
  const [showContractDetails, setShowContractDetails] = useState(false);
  const [showContractDocument, setShowContractDocument] = useState(false);
  const [isEditingContract, setIsEditingContract] = useState(false);
  const [filterBusiness, setFilterBusiness] = useState("all");
  const [filterStatus, setFilterStatus] = useState("all");
  const [preselectedWorkerId, setPreselectedWorkerId] = useState<string | undefined>(undefined);
  const [viewMode, setViewMode] = useState<'card' | 'list'>('card');
  const [sortBy, setSortBy] = useState<'worker' | 'role' | 'country' | 'status' | 'date'>('date');
  const [contractsPage, setContractsPage] = useState(1);
  const CONTRACTS_PAGE_SIZE = 12;

  // Map the page's filter labels onto the server's status param.
  // 'signed' and 'pending_signature' are derived from signing audit columns
  // server-side, not values of the contract_status enum.
  const statusFilterToServer: Record<string, string | undefined> = {
    all: undefined,
    ready_to_issue: "ready_to_issue",
    active: "active",
    signed: "signed",
    pending_signature: "pending_signature",
  };
  const { user, isAuthenticated, isLoading } = useAuth();
  const { toast } = useToast();
  const [location, setLocation] = useLocation();
  
  usePageHeader(
    "Contracts",
    (user as any)?.userType === 'worker' ? "View your employment contracts" : "Manage employment contracts, e-signatures and acknowledgments"
  );
  
  // Only load data when on contracts page
  const isOnContractsPage = location === '/contracts';
  
  // Check for workerId URL parameter and open wizard if present
  useEffect(() => {
    if (isOnContractsPage) {
      const urlParams = new URLSearchParams(window.location.search);
      const workerId = urlParams.get('workerId');
      if (workerId) {
        if (businessProfileIncomplete) {
          setShowProfileRequired(true);
        } else {
          setPreselectedWorkerId(workerId);
          setShowContractWizard(true);
        }
        // Clear URL parameter after reading it
        window.history.replaceState({}, '', '/contracts');
      }
    }
  }, [isOnContractsPage]);

  // Fetch businesses for SDP internal filtering - only when on contracts page
  const { data: businesses = [] } = useQuery<any[]>({
    queryKey: ["/api/businesses"],
    enabled: (user as any)?.userType === 'sdp_internal' && isOnContractsPage,
  });

  // Reset page when any filter / sort changes.
  useEffect(() => {
    setContractsPage(1);
  }, [filterBusiness, filterStatus, sortBy]);

  const contractsListParams = useMemo(() => ({
    page: contractsPage,
    pageSize: CONTRACTS_PAGE_SIZE,
    sortBy,
    status: statusFilterToServer[filterStatus],
    businessId: filterBusiness !== "all" ? filterBusiness : undefined,
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [contractsPage, sortBy, filterStatus, filterBusiness]);

  // Server-paginated contract list. Filters / sort / page travel via queryKey so
  // React Query refetches on any change.
  const { data: contractListData, isLoading: isLoadingContracts, error: contractsError, refetch: refetchContracts } = useQuery<{
    items: any[]; total: number; page: number; pageSize: number;
  }>({
    queryKey: ['/api/contracts/list', contractsListParams],
    queryFn: async () => {
      const qs = new URLSearchParams();
      qs.set('page', String(contractsListParams.page));
      qs.set('pageSize', String(contractsListParams.pageSize));
      qs.set('sortBy', contractsListParams.sortBy);
      if (contractsListParams.status) qs.set('status', contractsListParams.status);
      if (contractsListParams.businessId) qs.set('businessId', contractsListParams.businessId);
      return (await apiRequest('GET', `/api/contracts/list?${qs.toString()}`)).json();
    },
    enabled: isAuthenticated && isOnContractsPage,
    // Keep the previous page on screen during filter / search / sort / page
    // refetches so inputs don't unmount and lose focus mid-typing.
    placeholderData: keepPreviousData,
  });

  const allContracts = contractListData?.items ?? [];
  const selectedContract = selectedContractSnapshot
    ? (allContracts.find((c: any) => c.id === selectedContractSnapshot.id) ?? selectedContractSnapshot)
    : null;
  const totalContracts = contractListData?.total ?? 0;
  const totalContractPages = Math.max(1, Math.ceil(totalContracts / CONTRACTS_PAGE_SIZE));

  // Filtering / sorting / pagination are all server-side now. Keep this alias to
  // minimise churn in the JSX below.
  const filteredAndSortedContracts = allContracts;

  // Quick actions (triple-dot menu beside View Details).
  const openQuickAction = (contract: any, action: 'confirm' | 'renew' | 'extend') => {
    // A renewal creates a contract, so it gets the same business-profile block as the wizard.
    if (action === 'renew' && businessProfileIncomplete) {
      setShowProfileRequired(true);
      return;
    }
    setActionContract(contract);
    setActiveAction(action);
  };
  const closeQuickAction = (open: boolean) => {
    if (!open) {
      setActiveAction(null);
      setActionContract(null);
    }
  };

  useEffect(() => {
    if (!pendingOpenContractId) return;
    const row = allContracts.find((c: any) => c.id === pendingOpenContractId);
    if (row) {
      setSelectedContract(row);
      setShowContractDetails(true);
      setPendingOpenContractId(null);
    }
  }, [allContracts, pendingOpenContractId]);

  // Fetch workers and countries for contract wizard - only when on contracts page
  const { data: workers = [] } = useQuery<any[]>({
    queryKey: ['/api/workers'],
    enabled: isAuthenticated && isOnContractsPage,
  });

  const { data: countries = [] } = useQuery<any[]>({
    queryKey: ['/api/countries'],
    enabled: isAuthenticated && isOnContractsPage,
  });

  // Send contract for signing mutation
  const [showRecallDialog, setShowRecallDialog] = useState(false);
  const [contractToRecall, setContractToRecall] = useState<any>(null);
  const [showRenegotiateDialog, setShowRenegotiateDialog] = useState(false);
  const [contractToRenegotiate, setContractToRenegotiate] = useState<any>(null);

  const sendForSigningMutation = useMutation({
    // Takes the contract row: the toast wording follows its signing mode and the
    // response says whether the email actually left (sendEmail never throws).
    mutationFn: async (contract: any) => {
      const res = await apiRequest("POST", `/api/contracts/${contract.id}/send-for-signing`);
      const body = await res.json().catch(() => ({}));
      return { contract, body };
    },
    onSuccess: ({ contract, body }) => {
      const vocab = getSigningVocabulary(contract?.signingMode);
      if (body?.emailSent === false) {
        toast({
          title: "Email not sent",
          description: `The contract is ready for ${vocab.nounAction}, but the email could not be sent. Check the email settings and send it again.`,
          variant: "destructive",
        });
      } else {
        toast({ title: "Contract Sent", description: vocab.sentToast });
      }
      queryClient.invalidateQueries({
        predicate: (query) => {
          const key = query.queryKey;
          return Array.isArray(key) && typeof key[0] === 'string' && key[0].startsWith('/api/contracts');
        }
      });
    },
    onError: (error) => {
      toast({
        title: "Error",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  // Re-render the saved contract document so newly-added remuneration lines, role title etc.
  // show up without having to re-send the contract for signing.
  const refreshDocumentMutation = useMutation({
    mutationFn: async (contractId: string) => {
      return await apiRequest("POST", `/api/contracts/${contractId}/refresh-document`);
    },
    onSuccess: () => {
      toast({
        title: "Document Refreshed",
        description: "Contract document has been re-rendered with the latest data.",
      });
      queryClient.invalidateQueries({
        predicate: (query) => {
          const key = query.queryKey;
          return Array.isArray(key) && typeof key[0] === 'string' && key[0].startsWith('/api/contracts');
        },
      });
    },
    onError: (error: any) => {
      toast({
        title: "Refresh Failed",
        description: error?.message || 'Could not regenerate the contract document.',
        variant: "destructive",
      });
    },
  });

  // The worker's Sign button: the server only stores a hash of the link, so ask for a new one.
  const openSigningMutation = useMutation({
    mutationFn: async (contractId: string) =>
      (await apiRequest('POST', `/api/contracts/${contractId}/signing-link`)).json(),
    onSuccess: (data: { path: string }) => setLocation(data.path),
    onError: (error: any) =>
      toast({ title: "Could not open the contract", description: extractApiErrorMessage(error, "Please try again."), variant: "destructive" }),
  });

  const recallContractMutation = useMutation({
    mutationFn: async (contractId: string) => {
      return await apiRequest("POST", `/api/contracts/${contractId}/recall`);
    },
    onSuccess: () => {
      toast({
        title: "Contract Recalled",
        description: "The request has been cancelled. You can now edit and re-send the contract.",
      });
      setShowRecallDialog(false);
      setContractToRecall(null);
      queryClient.invalidateQueries({
        predicate: (query) => {
          const key = query.queryKey;
          return Array.isArray(key) && typeof key[0] === 'string' && key[0].startsWith('/api/contracts');
        }
      });
    },
    onError: (error) => {
      toast({
        title: "Error",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  // Renegotiate / reissue a fully-signed contract. Unlocks the contract back to a draft state,
  // preserving the previously-signed instance as audit history.
  const renegotiateContractMutation = useMutation({
    mutationFn: async (contractId: string) => {
      return await apiRequest("POST", `/api/contracts/${contractId}/renegotiate`);
    },
    onSuccess: () => {
      toast({
        title: "Contract Reopened",
        description: "The contract has been unlocked for editing. The previous signed or acknowledged record is preserved as audit history.",
      });
      setShowRenegotiateDialog(false);
      setContractToRenegotiate(null);
      queryClient.invalidateQueries({
        predicate: (query) => {
          const key = query.queryKey;
          return Array.isArray(key) && typeof key[0] === 'string' && key[0].startsWith('/api/contracts');
        }
      });
    },
    onError: (error: any) => {
      toast({
        title: "Renegotiate Failed",
        description: error?.message || 'Could not reopen the contract.',
        variant: "destructive",
      });
    },
  });

  return {
    showContractWizard,
    setShowContractWizard,
    showAiContractChat,
    setShowAiContractChat,
    showProfileRequired,
    setShowProfileRequired,
    openCreateWizard,
    openAiContractChat,
    setSelectedContract,
    actionContract,
    activeAction,
    pendingOpenContractId,
    setPendingOpenContractId,
    deleteTarget,
    setDeleteTarget,
    acknowledgeTarget,
    setAcknowledgeTarget,
    showContractDetails,
    setShowContractDetails,
    showContractDocument,
    setShowContractDocument,
    isEditingContract,
    setIsEditingContract,
    filterBusiness,
    setFilterBusiness,
    filterStatus,
    setFilterStatus,
    preselectedWorkerId,
    setPreselectedWorkerId,
    viewMode,
    setViewMode,
    sortBy,
    setSortBy,
    contractsPage,
    setContractsPage,
    CONTRACTS_PAGE_SIZE,
    user,
    isAuthenticated,
    isLoading,
    toast,
    businesses,
    contractListData,
    isLoadingContracts,
    contractsError,
    refetchContracts,
    allContracts,
    selectedContract,
    totalContracts,
    totalContractPages,
    filteredAndSortedContracts,
    openQuickAction,
    closeQuickAction,
    workers,
    countries,
    showRecallDialog,
    setShowRecallDialog,
    contractToRecall,
    setContractToRecall,
    showRenegotiateDialog,
    setShowRenegotiateDialog,
    contractToRenegotiate,
    setContractToRenegotiate,
    sendForSigningMutation,
    refreshDocumentMutation,
    openSigningMutation,
    recallContractMutation,
    renegotiateContractMutation,
  };
}

export type ContractsPageState = ReturnType<typeof useContractsPage>;
