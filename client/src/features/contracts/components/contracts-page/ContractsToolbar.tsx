import { Sparkles, Plus, LayoutGrid, List as ListIcon, ArrowUpDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "@/components/ui/select";
import type { ContractsPageState } from "@/features/contracts/hooks/useContractsPage";

/** Filters, sorting, view mode and the create buttons. */
export function ContractsToolbar({ page }: { page: ContractsPageState }) {
  const {
    user, filterBusiness, setFilterBusiness, businesses, filterStatus, setFilterStatus,
    openAiContractChat, openCreateWizard, viewMode, setViewMode, sortBy, setSortBy,
  } = page;

  return (
    <div className="flex flex-col gap-4">
      {/* Top Row: Filters and Create Button. Wraps on tablets, where the
          filters and buttons don't fit on one line beside the sidebar. */}
      <div className="flex flex-wrap justify-between items-center gap-3">
        <div className="flex flex-wrap gap-4">
          {(user as any)?.userType === 'sdp_internal' && (
            <>
              <Select value={filterBusiness} onValueChange={setFilterBusiness}>
                <SelectTrigger className="w-48" data-testid="select-filter-client">
                  <SelectValue placeholder="Filter by client" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Clients</SelectItem>
                  {(businesses as any[]).map((business: any) => (
                    <SelectItem key={business.id} value={business.id}>
                      {business.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
          
              <Select value={filterStatus} onValueChange={setFilterStatus}>
                <SelectTrigger className="w-48" data-testid="select-filter-status">
                  <SelectValue placeholder="Filter by status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Contracts</SelectItem>
                  <SelectItem value="ready_to_issue">Ready to Issue</SelectItem>
                  <SelectItem value="active">Active Contracts</SelectItem>
                  <SelectItem value="signed">Signed / Acknowledged</SelectItem>
                  <SelectItem value="pending_signature">Pending Signature / Acknowledgment</SelectItem>
                </SelectContent>
              </Select>
            </>
          )}
        </div>
    
        {/* Only show Create Contract button for business users and SDP internal */}
        {(user as any)?.userType !== 'worker' && (
          <div className="flex items-center gap-2">
            {(user as any)?.featureFlags?.aiContractDraftEnabled && (
              <Button
                variant="outline"
                onClick={openAiContractChat}
                data-testid="button-draft-with-ai"
              >
                <Sparkles className="mr-2 h-4 w-4" />
                Create Contract with AI
              </Button>
            )}
            <Button onClick={openCreateWizard} data-testid="button-create-contract">
              <Plus className="mr-2 h-4 w-4" />
              Create Contract
            </Button>
          </div>
        )}
      </div>

      {/* Bottom Row: View Toggle and Sort */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="text-sm text-muted-foreground mr-2">View:</span>
          <div className="flex border border-secondary-300 rounded-md overflow-hidden">
            <Button
              variant={viewMode === 'card' ? 'default' : 'ghost'}
              size="sm"
              onClick={() => setViewMode('card')}
              className="rounded-none border-r border-secondary-300"
              data-testid="button-view-card"
            >
              <LayoutGrid className="h-4 w-4 mr-1" />
              Card
            </Button>
            <Button
              variant={viewMode === 'list' ? 'default' : 'ghost'}
              size="sm"
              onClick={() => setViewMode('list')}
              className="rounded-none"
              data-testid="button-view-list"
            >
              <ListIcon className="h-4 w-4 mr-1" />
              List
            </Button>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <ArrowUpDown className="h-4 w-4 text-muted-foreground" />
          <Select value={sortBy} onValueChange={(value: any) => setSortBy(value)}>
            <SelectTrigger className="w-40" data-testid="select-sort-by">
              <SelectValue placeholder="Sort by" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="date">Date Created</SelectItem>
              <SelectItem value="worker">Worker Name</SelectItem>
              <SelectItem value="role">Role/Title</SelectItem>
              <SelectItem value="country">Country</SelectItem>
              <SelectItem value="status">Status</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>
    </div>
  );
}
