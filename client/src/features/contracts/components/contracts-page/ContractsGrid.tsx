import type { ReactElement } from "react";
import { Building2, MapPin, DollarSign, CheckCircle, FileText, Plus } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from "@/components/ui/card";
import {
  ContractLifecyclePills,
} from "@/features/contracts/components/contracts-page/ContractLifecyclePills";
import { ContractStatusBadge } from "@/features/contracts/components/contracts-page/ContractStatusBadge";
import { getSigningVocabulary } from "@shared/contractHelpers";
import type { ContractsPageState } from "@/features/contracts/hooks/useContractsPage";

/** Contracts as cards. */
export function ContractsGrid({
  page,
  renderViewWithActions,
}: {
  page: ContractsPageState;
  renderViewWithActions: (contract: any, opts: { fullWidth: boolean; label: string; testId: string; }) => ReactElement;
}) {
  const { filteredAndSortedContracts, user, openSigningMutation, openCreateWizard } = page;

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 auto-rows-fr">
      {filteredAndSortedContracts.map((contract) => {
        const employmentLabel = contract.employmentType?.replace(/_/g, ' ').replace(/\b\w/g, (l: string) => l.toUpperCase());
        const isMultiRate = contract.rateStructure === 'multiple' && Array.isArray((contract as any).rateLines) && (contract as any).rateLines.length > 0;
        const fmt = (d: string | Date) => new Date(d).toLocaleDateString('en-AU', { day: '2-digit', month: 'short', year: 'numeric' });
        return (
          <Card
            key={contract.id}
            className="flex flex-col hover:shadow-md hover:border-primary/30 transition-all overflow-hidden"
            data-testid={`card-contract-${contract.id}`}
          >
            <CardHeader className="pb-3">
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-1 flex-1 min-w-0">
                  <CardTitle
                    className="text-lg leading-snug line-clamp-2 break-words"
                    title={contract.contractName || contract.customRoleTitle || contract.roleTitle?.name || 'Contract'}
                  >
                    {contract.contractName || contract.customRoleTitle || contract.roleTitle?.name || 'Contract'}
                  </CardTitle>
                  <CardDescription className="text-sm truncate">
                    {contract.worker?.firstName} {contract.worker?.lastName}
                  </CardDescription>
                </div>
                <div className="flex-shrink-0">
                  <ContractStatusBadge contract={contract} />
                </div>
              </div>

              {/* Inline meta-pills — uniform height regardless of content */}
              <div className="flex flex-wrap gap-1.5 pt-2">
                {employmentLabel && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-medium text-secondary-700 bg-secondary-100 rounded-full px-2 py-0.5">
                    <Building2 className="h-3 w-3" />{employmentLabel}
                  </span>
                )}
                {contract.country?.name && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-medium text-secondary-700 bg-secondary-100 rounded-full px-2 py-0.5">
                    <MapPin className="h-3 w-3" />{contract.country.name}
                  </span>
                )}
                {(contract as any).thirdPartyBusinessName && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-700 bg-amber-50 border border-amber-200 rounded-full px-2 py-0.5">
                    <Building2 className="h-3 w-3" />3rd Party
                  </span>
                )}
                <ContractLifecyclePills contract={contract} userType={(user as any)?.userType} />
              </div>
            </CardHeader>

            <CardContent className="flex flex-col gap-3 flex-1">
              {/* Compensation block — visually distinct */}
              <div className="rounded-lg border border-emerald-100 bg-emerald-50/40 px-3 py-2.5">
                {isMultiRate ? (
                  <>
                    <div className="flex items-center justify-between">
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-emerald-700">
                        <DollarSign className="h-3.5 w-3.5" />Multiple Rates
                      </span>
                      <span className="text-[11px] font-medium text-emerald-700/80">
                        {(contract as any).rateLines.length} project{(contract as any).rateLines.length === 1 ? '' : 's'}
                      </span>
                    </div>
                    <div className="mt-2 divide-y divide-emerald-100">
                      {(contract as any).rateLines.map((rl: any) => (
                        <div key={rl.id} className="flex items-center justify-between py-1 text-xs">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className="font-medium truncate text-secondary-900">{rl.projectName || rl.description || 'Rate line'}</span>
                            {rl.isDefault && <Badge variant="outline" className="text-[9px] px-1 py-0 h-4">Default</Badge>}
                          </div>
                          <span className="font-semibold tabular-nums whitespace-nowrap text-secondary-900">
                            {rl.currency || contract.currency} {parseFloat(rl.rate || '0').toLocaleString()}/{(rl.rateType || contract.rateType) === 'daily' ? 'day' : (rl.rateType || contract.rateType) === 'hourly' ? 'hr' : (rl.rateType || contract.rateType)}
                          </span>
                        </div>
                      ))}
                    </div>
                  </>
                ) : (
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-emerald-700">
                      <DollarSign className="h-3.5 w-3.5" />Worker Rate
                    </span>
                    <span className="text-sm font-semibold tabular-nums text-secondary-900">
                      {contract.currency} {contract.rate} <span className="text-secondary-500 font-normal">/ {contract.rateType}</span>
                    </span>
                  </div>
                )}
              </div>

              {/* Optional SDP-only billing-lines indicator */}
              {((user as any)?.userType === 'sdp_internal' || (user as any)?.userType === 'sdp_super_admin') && (
                <div className={`flex items-center text-xs font-medium rounded-md px-2.5 py-1.5 border ${
                  (contract as any).billingLines?.length > 0
                    ? 'text-blue-700 bg-blue-50 border-blue-200'
                    : 'text-gray-500 bg-gray-50 border-gray-200'
                }`}>
                  <DollarSign className={`mr-1.5 h-3.5 w-3.5 flex-shrink-0 ${
                    (contract as any).billingLines?.length > 0 ? 'text-blue-600' : 'text-gray-400'
                  }`} />
                  {(contract as any).billingLines?.length > 0
                    ? `${(contract as any).billingLines.length} Billing Line${(contract as any).billingLines.length > 1 ? 's' : ''}`
                    : 'No Billing Lines'}
                </div>
              )}

              {/* SDP-only remuneration lines preview — fixed shape so the card layout doesn't reflow when lines are added */}
              {((user as any)?.userType === 'sdp_internal' || (user as any)?.userType === 'sdp_super_admin') && (() => {
                const lines = (contract as any).remunerationLines as any[] | undefined;
                const count = Array.isArray(lines) ? lines.length : 0;
                return (
                  <div className={`rounded-md border px-2.5 py-1.5 text-xs ${count > 0 ? 'border-green-200 bg-green-50/60 text-green-900' : 'border-gray-200 bg-gray-50 text-gray-500'}`}>
                    <div className="flex items-center justify-between font-medium">
                      <span className="inline-flex items-center gap-1.5">
                        <DollarSign className={`h-3.5 w-3.5 ${count > 0 ? 'text-green-700' : 'text-gray-400'}`} />
                        {count > 0 ? `${count} Remuneration Line${count === 1 ? '' : 's'}` : 'No Remuneration Lines'}
                      </span>
                    </div>
                    {count > 0 && (
                      <div className="mt-1.5 space-y-0.5">
                        {lines!.slice(0, 3).map((rl: any) => (
                          <div key={rl.id} className="flex items-center justify-between gap-2">
                            <span className="truncate">{rl.description || rl.payItemName || 'Untitled'}</span>
                            <span className="font-semibold tabular-nums whitespace-nowrap">
                              {contract.currency} {parseFloat(rl.amount || '0').toLocaleString()}
                            </span>
                          </div>
                        ))}
                        {count > 3 && (
                          <div className="text-[10px] text-green-700/70">+{count - 3} more</div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })()}

              {/* Spacer pushes the dates block to the bottom of the content area */}
              <div className="flex-1" />

              {/* Compact dates block — same shape on every card */}
              <dl className="grid grid-cols-2 gap-x-3 gap-y-1 text-[11px] pt-3 border-t border-secondary-100">
                <div>
                  <dt className="text-secondary-500 uppercase tracking-wide">Start</dt>
                  <dd className="font-medium text-secondary-900">{fmt(contract.startDate)}</dd>
                </div>
                <div>
                  <dt className="text-secondary-500 uppercase tracking-wide">End</dt>
                  <dd className="font-medium text-secondary-900">{contract.endDate ? fmt(contract.endDate) : 'Ongoing'}</dd>
                </div>
                <div className="col-span-2">
                  <dt className="text-secondary-500 uppercase tracking-wide">Created</dt>
                  <dd className="font-medium text-secondary-900">{fmt(contract.createdAt)}</dd>
                </div>
              </dl>
            </CardContent>

            <CardFooter className="border-t border-secondary-100 bg-secondary-50/40 px-4 py-3 flex flex-col gap-2">
              {/* Worker-side: contract is awaiting their signature → quick "Sign Contract" link.
                  Falls back to legacy email-only flow if no signing token has been issued yet. */}
              {(user as any)?.userType === 'worker' && !contract.signedAt && (contract as any).signingToken && (
                <Button
                  size="sm"
                  className="w-full bg-primary-600 hover:bg-primary-700 text-white"
                  disabled={openSigningMutation.isPending}
                  onClick={() => openSigningMutation.mutate(contract.id)}
                  data-testid={`button-sign-contract-${contract.id}`}
                >
                  <CheckCircle className="mr-2 h-4 w-4" />
                  {getSigningVocabulary((contract as any).signingMode).workerAction}
                </Button>
              )}
              {renderViewWithActions(contract, { fullWidth: true, label: 'View Details', testId: `button-view-details-${contract.id}` })}
            </CardFooter>
          </Card>
        );
      })}
    {filteredAndSortedContracts.length === 0 && (
      <div className="col-span-full">
        <Card className="text-center py-12">
          <CardContent>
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
          </CardContent>
        </Card>
      </div>
    )}
    </div>
  );
}
