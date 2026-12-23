import type { ReactElement } from "react";
import { MapPin, DollarSign, FileText, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Table, TableHeader, TableRow, TableHead, TableBody, TableCell } from "@/components/ui/table";
import {
  ContractLifecyclePills,
} from "@/features/contracts/components/contracts-page/ContractLifecyclePills";
import { ContractStatusBadge } from "@/features/contracts/components/contracts-page/ContractStatusBadge";
import type { ContractsPageState } from "@/features/contracts/hooks/useContractsPage";

/** Contracts as a table. */
export function ContractsTable({
  page,
  renderViewWithActions,
}: {
  page: ContractsPageState;
  renderViewWithActions: (contract: any, opts: { fullWidth: boolean; label: string; testId: string; }) => ReactElement;
}) {
  const { filteredAndSortedContracts, user, openCreateWizard } = page;

  return (
    <div className="bg-white rounded-lg shadow">
      {filteredAndSortedContracts.length > 0 ? (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Worker</TableHead>
              <TableHead>Role/Title</TableHead>
              <TableHead>Country</TableHead>
              <TableHead>Employment Type</TableHead>
              <TableHead>Rate</TableHead>
              <TableHead>Start Date</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filteredAndSortedContracts.map((contract) => (
              <TableRow key={contract.id} className="hover:bg-secondary-50">
                <TableCell className="font-medium">
                  {contract.worker?.firstName} {contract.worker?.lastName}
                </TableCell>
                <TableCell>
                  {contract.contractName || contract.customRoleTitle || contract.roleTitle?.name || 'Contract'}
                </TableCell>
                <TableCell>
                  <div className="flex items-center">
                    <MapPin className="mr-1 h-3 w-3 text-muted-foreground" />
                    {contract.country?.name}
                  </div>
                </TableCell>
                <TableCell>
                  {contract.employmentType?.replace(/_/g, ' ').replace(/\b\w/g, (l: string) => l.toUpperCase())}
                </TableCell>
                <TableCell>
                  <div className="flex items-center">
                    <DollarSign className="mr-1 h-3 w-3 text-muted-foreground" />
                    {contract.currency} {contract.rate}/{contract.rateType}
                  </div>
                </TableCell>
                <TableCell className="text-sm text-muted-foreground">
                  {new Date(contract.startDate).toLocaleDateString()}
                </TableCell>
                <TableCell>
                  <div className="flex flex-col gap-1">
                    <ContractStatusBadge contract={contract} />
                    {(contract as any).thirdPartyBusinessName && (
                      <span className="text-xs text-amber-700 bg-amber-50 rounded px-1.5 py-0.5 border border-amber-200">
                        3rd Party: {(contract as any).thirdPartyBusinessName}
                      </span>
                    )}
                    <div className="flex flex-wrap gap-1">
                      <ContractLifecyclePills contract={contract} userType={(user as any)?.userType} />
                    </div>
                  </div>
                </TableCell>
                <TableCell className="text-right">
                  {renderViewWithActions(contract, { fullWidth: false, label: 'View', testId: `button-view-details-list-${contract.id}` })}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      ) : (
        <div className="text-center py-12">
          <FileText className="mx-auto h-12 w-12 text-muted-foreground mb-4" />
          <h3 className="text-lg font-semibold mb-2">No contracts yet</h3>
          <p className="text-muted-foreground mb-4">
            {(user as any)?.userType === 'worker' ? 
              "No contracts have been assigned to you yet." :
              "Create your first contract to get started with managing employment agreements."
            }
          </p>
          {(user as any)?.userType !== 'worker' && (
            <Button onClick={openCreateWizard} data-testid="button-create-first-contract">
              <Plus className="mr-2 h-4 w-4" />
              Create Your First Contract
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
