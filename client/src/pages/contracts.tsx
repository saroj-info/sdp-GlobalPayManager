import { useState, useEffect, useMemo } from "react";
import { useQuery, useMutation, keepPreviousData } from "@tanstack/react-query";
import { useLocation } from "wouter";
import { useToast } from "@/hooks/use-toast";
import { queryClient, apiRequest, extractApiErrorMessage } from "@/lib/queryClient";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Plus, FileText, Clock, CheckCircle, AlertCircle, Users, Building2, MapPin, DollarSign, Edit, Save, X, Mail, ExternalLink, LayoutGrid, List as ListIcon, ArrowUpDown, RotateCcw, Lock, ChevronDown, ChevronUp, Trash2, Info, Sparkles, RefreshCw, ClipboardCheck } from "lucide-react";
import { Loader, PageLoader } from "@/components/ui/loader";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ContractWizardModal } from "@/components/modals/contract-wizard-modal";
import { AiContractChatModal } from "@/components/modals/ai-contract-chat-modal";
import { BusinessProfileRequiredDialog } from "@/components/modals/business-profile-required-dialog";
import { BillingTermsDialog } from "@/components/modals/billing-terms-dialog";
import { requiresBillingTerms, type BillingTermsAcceptanceInput, type BillingTermsAcceptanceView } from "@shared/billingTerms";
import { useMissingBusinessDetails } from "@/hooks/useBusinessProfile";
import { useAuth } from "@/hooks/useAuth";
import { usePageHeader } from "@/contexts/AuthenticatedLayoutContext";
import { getContractStatusLabel, getContractStatusVariant, getSigningVocabulary } from "@shared/contractHelpers";
import { generatePeriodSchedule } from "@shared/timesheetPeriodCalculator";
import { DataPagination } from "@/components/ui/data-pagination";
import { ContractActionsMenu } from "@/components/contracts/contract-actions-menu";
import { NegotiatedRateCheckerPanel } from "@/components/contracts/NegotiatedRateCheckerPanel";
import { HostClientConfirmationDialog } from "@/components/modals/host-client-confirmation-dialog";
import { RecordAcknowledgmentDialog } from "@/components/modals/record-acknowledgment-dialog";
import { ContractRenewalDialog } from "@/components/modals/contract-renewal-dialog";
import { ContractExtendDialog } from "@/components/modals/contract-extend-dialog";
import { DeleteContractDialog } from "@/components/modals/delete-contract-dialog";
import { canRecordAcknowledgment, canUseContractActions, HOST_CLIENT_CONFIRMATION_LABELS, SIGNED_ON_BEHALF, type HostClientConfirmationStatus } from "@shared/contractLifecycle";
import { formatSummaryDate } from "@shared/contractSummary";
import { EMPLOYER_TYPE_BADGE, EMPLOYER_TYPE_LABEL, normaliseEmployerType } from "@shared/employerEntity";

interface ContractInstance {
  id: string;
  contractTitle: string;
  workerName: string;
  businessName: string;
  signatureStatus: string;
  sentAt: string | null;
  workerSignedAt: string | null;
  businessSignedAt: string | null;
  createdAt: string;
  template: any;
  worker: any;
}

function ContractStatusBadge({ contract }: { contract: any }) {
  if (!contract) return null;
  
  // Use derived signature status if available, otherwise fall back to legacy status
  const derivedStatus = contract.derivedSignatureStatus || contract.status || 'draft';
  const termExpired = contract.termExpired;
  
  const icons: Record<string, any> = {
    signed: CheckCircle,
    pending: AlertCircle,
    expired: Clock,
    declined: X,
    draft: FileText,
  };

  const Icon = icons[derivedStatus] || FileText;
  const variant = getContractStatusVariant(derivedStatus);
  const label = getContractStatusLabel(derivedStatus, contract.signingMode);

  return (
    <div className="flex gap-2 flex-shrink-0">
      <Badge variant={variant} className="gap-1 whitespace-nowrap">
        <Icon className="h-3 w-3 flex-shrink-0" />
        {label}
      </Badge>
      {termExpired && (
        <Badge variant="destructive" className="gap-1 whitespace-nowrap">
          <AlertCircle className="h-3 w-3 flex-shrink-0" />
          Term Expired
        </Badge>
      )}
    </div>
  );
}

// Triple-dot quick-actions menu beside "View Details" / "View" (renewal,
// extension, host client confirmation). Hidden for now (2026-10-15); set to
// true to show it again. The dialogs, pills, lineage rows and the details
// modal's confirmation panel stay available.
const CONTRACT_QUICK_ACTIONS_ENABLED = true;

const fmtDay = (d: string | Date | null | undefined) =>
  d ? new Date(d).toLocaleDateString('en-AU', { day: '2-digit', month: 'short', year: 'numeric' }) : '';

const describeLinkedContract = (c: any) =>
  `${c?.contractName || c?.customRoleTitle || 'Contract'} (${fmtDay(c?.startDate)} – ${c?.endDate ? fmtDay(c.endDate) : 'Ongoing'})`;

const confirmationPillClass: Record<HostClientConfirmationStatus, string> = {
  confirmed: 'text-green-700 bg-green-50 border-green-200',
  pending: 'text-amber-700 bg-amber-50 border-amber-200',
  declined: 'text-red-700 bg-red-50 border-red-200',
};

const confirmationBadgeClass: Record<HostClientConfirmationStatus, string> = {
  confirmed: 'bg-green-100 text-green-800 hover:bg-green-100',
  pending: 'bg-amber-100 text-amber-800 hover:bg-amber-100',
  declined: 'bg-red-100 text-red-800 hover:bg-red-100',
};

/** Renewal links and the host client confirmation as small pills (card header and list status cell). */
function ContractLifecyclePills({ contract, userType }: { contract: any; userType?: string }) {
  const status = contract?.hostClientConfirmationStatus as HostClientConfirmationStatus | null | undefined;
  const renewals: any[] = Array.isArray(contract?.renewals) ? contract.renewals : [];
  const renewedFrom = contract?.renewedFrom;
  const showConfirmation = !!status && !!contract?.isForClient && userType !== 'worker';
  const isAcknowledgment = contract?.signingMode === 'acknowledgment';
  // Business-owned entity (SaaS): the business employs the worker, not SDP.
  const isOwnEntity = contract?.employerType === 'business_entity';
  if (!showConfirmation && !renewedFrom && renewals.length === 0 && !isAcknowledgment && !isOwnEntity) return null;
  return (
    <>
      {isOwnEntity && (
        <span
          className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-full px-2 py-0.5"
          title={`Employed by the business's own entity${contract?.employer?.name ? `: ${contract.employer.name}` : ''} (SDP provides the platform)`}
          data-testid={`pill-own-entity-${contract.id}`}
        >
          <Building2 className="h-3 w-3" />{EMPLOYER_TYPE_BADGE.business_entity}
        </span>
      )}
      {isAcknowledgment && (
        <span
          className="inline-flex items-center gap-1 text-[11px] font-medium text-secondary-700 bg-secondary-100 border border-secondary-200 rounded-full px-2 py-0.5"
          title="Signed outside the platform — the worker acknowledges a summary of the key terms; no generated document"
          data-testid={`pill-signed-outside-${contract.id}`}
        >
          <ClipboardCheck className="h-3 w-3" />Signed outside platform
        </span>
      )}
      {renewedFrom && (
        <span
          className="inline-flex items-center gap-1 text-[11px] font-medium text-blue-700 bg-blue-50 border border-blue-200 rounded-full px-2 py-0.5"
          title={`Renewal of ${describeLinkedContract(renewedFrom)}`}
          data-testid={`pill-renewal-of-${contract.id}`}
        >
          <RefreshCw className="h-3 w-3" />Renewal
        </span>
      )}
      {renewals.length > 0 && (
        <span
          className="inline-flex items-center gap-1 text-[11px] font-medium text-blue-700 bg-blue-50 border border-blue-200 rounded-full px-2 py-0.5"
          title={`Renewed as ${renewals.map(describeLinkedContract).join('; ')}`}
          data-testid={`pill-renewed-${contract.id}`}
        >
          <RefreshCw className="h-3 w-3" />Renewed
        </span>
      )}
      {showConfirmation && status && (
        <span
          className={`inline-flex items-center gap-1 text-[11px] font-medium border rounded-full px-2 py-0.5 ${confirmationPillClass[status]}`}
          data-testid={`pill-host-client-confirmation-${contract.id}`}
        >
          <ClipboardCheck className="h-3 w-3" />{HOST_CLIENT_CONFIRMATION_LABELS[status]}
        </span>
      )}
    </>
  );
}

/** "Renewal of …" / "Renewed as …" rows under the key details of the contract summary. */
function ContractLineageSection({ contract, findOnPage, onSelect }: {
  contract: any;
  findOnPage: (id: string) => any | undefined;
  onSelect: (row: any) => void;
}) {
  const renewedFrom = contract?.renewedFrom;
  const renewals: any[] = Array.isArray(contract?.renewals) ? contract.renewals : [];
  if (!renewedFrom && renewals.length === 0) return null;
  const row = (label: string, linked: any) => {
    const onPage = findOnPage(linked.id);
    return (
      <div key={`${label}-${linked.id}`} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2 text-sm" data-testid={`row-lineage-${linked.id}`}>
        <span>
          <span className="text-xs text-muted-foreground">{label}: </span>
          <span className="font-medium">{linked.contractName || linked.customRoleTitle || 'Contract'}</span>
          <span className="text-muted-foreground"> ({fmtDay(linked.startDate)} – {linked.endDate ? fmtDay(linked.endDate) : 'Ongoing'})</span>
        </span>
        {onPage ? (
          <Button type="button" variant="ghost" size="sm" onClick={() => onSelect(onPage)} data-testid={`button-lineage-view-${linked.id}`}>
            View
          </Button>
        ) : (
          <span className="text-xs text-muted-foreground">Not on this page</span>
        )}
      </div>
    );
  };
  return (
    <div className="border rounded-lg overflow-hidden divide-y" data-testid="section-contract-lineage">
      {renewedFrom && row('Renewal of', renewedFrom)}
      {renewals.map((r) => row('Renewed as', r))}
    </div>
  );
}

/** Host client confirmation panel in the contract summary (Customer Work only). */
function HostClientConfirmationPanel({ contract, canUpdate, showNote, onUpdate }: {
  contract: any;
  canUpdate: boolean;
  showNote: boolean;
  onUpdate: () => void;
}) {
  const { toast } = useToast();
  const [docOpening, setDocOpening] = useState(false);
  const status = contract?.hostClientConfirmationStatus as HostClientConfirmationStatus | null | undefined;

  const openDocument = async () => {
    setDocOpening(true);
    try {
      const res = await apiRequest('GET', `/api/contracts/${contract.id}/host-client-confirmation/document-url`);
      const { url } = (await res.json()) as { url: string };
      window.open(url, '_blank', 'noopener');
    } catch (err) {
      toast({ title: "Couldn't open the file", description: extractApiErrorMessage(err, 'Please try again.'), variant: 'destructive' });
    } finally {
      setDocOpening(false);
    }
  };

  return (
    <div className="border rounded-lg overflow-hidden" data-testid="panel-host-client-confirmation">
      <div className="px-4 py-2 bg-secondary-50 border-b flex items-center justify-between gap-2">
        <p className="text-xs font-semibold uppercase tracking-wide text-secondary-700">Host Client Confirmation</p>
        {status ? (
          <Badge className={confirmationBadgeClass[status]} data-testid="badge-host-client-confirmation">{HOST_CLIENT_CONFIRMATION_LABELS[status]}</Badge>
        ) : (
          <Badge variant="outline" data-testid="badge-host-client-confirmation">Not recorded</Badge>
        )}
      </div>
      <div className="p-4 text-sm">
        {!status ? (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="text-muted-foreground">No confirmation from the host client has been recorded for this contract.</span>
            {canUpdate && (
              <Button type="button" size="sm" onClick={onUpdate} data-testid="button-host-client-confirmation-update">
                <ClipboardCheck className="h-4 w-4 mr-1" /> Record confirmation
              </Button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <p className="text-xs text-muted-foreground">Confirmed on</p>
              <p className="font-medium">{contract.hostClientConfirmedAt ? new Date(contract.hostClientConfirmedAt).toLocaleDateString() : '—'}</p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">PO / SOW reference</p>
              <p className="font-medium">{contract.hostClientReference || '—'}</p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Last updated</p>
              <p className="font-medium">{contract.hostClientConfirmationUpdatedAt ? new Date(contract.hostClientConfirmationUpdatedAt).toLocaleString() : '—'}</p>
            </div>
            {showNote && contract.hostClientConfirmationNote && (
              <div className="md:col-span-2">
                <p className="text-xs text-muted-foreground">Note</p>
                <p className="font-medium whitespace-pre-wrap">{contract.hostClientConfirmationNote}</p>
              </div>
            )}
            <div className="md:col-span-2 flex flex-wrap gap-2 pt-1">
              {contract.hostClientConfirmationDocumentPath && (
                <Button type="button" variant="outline" size="sm" onClick={openDocument} disabled={docOpening} data-testid="button-host-client-confirmation-document">
                  <ExternalLink className="h-4 w-4 mr-1" /> Confirmation file
                </Button>
              )}
              {canUpdate && (
                <Button type="button" variant="outline" size="sm" onClick={onUpdate} data-testid="button-host-client-confirmation-update">
                  <Edit className="h-4 w-4 mr-1" /> Update
                </Button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function SdpBillingLinesPanel({ contractId, isForClient }: { contractId: string; isForClient?: boolean }) {
  const { toast } = useToast();
  const [isOpen, setIsOpen] = useState(false);
  const [editingLine, setEditingLine] = useState<any>(null);
  const [newLine, setNewLine] = useState<any>(null);

  const { data: billingLines = [], isLoading } = useQuery<any[]>({
    queryKey: ['/api/contracts', contractId, 'billing-lines'],
    queryFn: async () => {
      const res = await apiRequest('GET', `/api/contracts/${contractId}/billing-lines`);
      return res.json();
    },
    enabled: isOpen,
  });

  // After any billing-line mutation, also invalidate the contracts list so the
  // billing-lines indicator on each card refreshes without a manual page reload.
  const invalidateBillingLineCaches = () => {
    queryClient.invalidateQueries({ queryKey: ['/api/contracts', contractId, 'billing-lines'] });
    queryClient.invalidateQueries({ queryKey: ['/api/contracts'] });
    queryClient.invalidateQueries({ queryKey: ['/api/contracts/business'] });
  };

  const saveMutation = useMutation({
    mutationFn: async (line: any) => {
      if (line.id) {
        const res = await apiRequest('PATCH', `/api/contracts/${contractId}/billing-lines/${line.id}`, line);
        return res.json();
      }
      const res = await apiRequest('POST', `/api/contracts/${contractId}/billing-lines`, line);
      return res.json();
    },
    onSuccess: () => {
      invalidateBillingLineCaches();
      setEditingLine(null);
      setNewLine(null);
      toast({ title: "Saved", description: "Billing line updated." });
    },
    onError: (e: any) => toast({ title: "Error", description: e.message, variant: "destructive" }),
  });

  const deleteMutation = useMutation({
    mutationFn: async (lineId: string) => {
      await apiRequest('DELETE', `/api/contracts/${contractId}/billing-lines/${lineId}`);
    },
    onSuccess: () => {
      invalidateBillingLineCaches();
      toast({ title: "Deleted", description: "Billing line removed." });
    },
    onError: (e: any) => toast({ title: "Error", description: e.message, variant: "destructive" }),
  });

  const defaultNewLine = () => ({
    description: '',
    lineType: 'percentage_of_pay',
    rate: '',
    amount: '',
    currency: 'USD',
    frequency: 'per_timesheet_period',
    paidBy: 'business',
    isActive: true,
    sortOrder: billingLines.length,
    notes: '',
  });

  const LineForm = ({ line, onSave, onCancel }: { line: any; onSave: (l: any) => void; onCancel: () => void }) => {
    const [form, setForm] = useState({ ...line });
    const [validationError, setValidationError] = useState('');
    const handleSave = () => {
      if (!form.description || !form.description.trim()) {
        setValidationError('Description is required');
        return;
      }
      if (!form.rate && form.rate !== 0) {
        setValidationError('Rate is required');
        return;
      }
      setValidationError('');
      onSave(form);
    };
    return (
      <div className="border border-blue-200 rounded-lg p-3 bg-blue-50 space-y-3">
        {validationError && (
          <p className="text-xs text-red-600 bg-red-50 border border-red-200 rounded px-2 py-1">{validationError}</p>
        )}
        <div className="grid grid-cols-2 gap-3">
          <div className="col-span-2">
            <label className="text-xs font-medium text-gray-600 mb-1 block">Description</label>
            <Input value={form.description} onChange={e => { setForm({ ...form, description: e.target.value }); setValidationError(''); }} placeholder="e.g. Management Fee" className={`h-8 text-sm ${validationError && !form.description?.trim() ? 'border-red-400' : ''}`} />
          </div>
          <div>
            <label className="text-xs font-medium text-gray-600 mb-1 block">Type</label>
            <Select value={form.lineType} onValueChange={v => setForm({ ...form, lineType: v })}>
              <SelectTrigger className="h-8 text-sm">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="percentage_of_pay">% of Pay</SelectItem>
                <SelectItem value="fixed_amount">Fixed Amount</SelectItem>
                <SelectItem value="fixed_percentage">Fixed %</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div>
            <label className="text-xs font-medium text-gray-600 mb-1 block">Rate</label>
            <Input value={form.rate} onChange={e => { setForm({ ...form, rate: e.target.value }); setValidationError(''); }} placeholder={form.lineType === 'fixed_amount' ? '500.00' : '0.15'} className="h-8 text-sm" />
          </div>
          <div>
            <label className="text-xs font-medium text-gray-600 mb-1 block">Currency</label>
            <Select value={form.currency || 'USD'} onValueChange={v => setForm({ ...form, currency: v })}>
              <SelectTrigger className="h-8 text-sm">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="AUD">AUD</SelectItem>
                <SelectItem value="NZD">NZD</SelectItem>
                <SelectItem value="USD">USD</SelectItem>
                <SelectItem value="GBP">GBP</SelectItem>
                <SelectItem value="SGD">SGD</SelectItem>
                <SelectItem value="CAD">CAD</SelectItem>
                <SelectItem value="EUR">EUR</SelectItem>
                <SelectItem value="INR">INR</SelectItem>
                <SelectItem value="PHP">PHP</SelectItem>
                <SelectItem value="JPY">JPY</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div>
            <label className="text-xs font-medium text-gray-600 mb-1 block">Frequency</label>
            <Select value={form.frequency} onValueChange={v => setForm({ ...form, frequency: v })}>
              <SelectTrigger className="h-8 text-sm">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="per_timesheet_period">Per Period</SelectItem>
                <SelectItem value="monthly">Monthly</SelectItem>
                <SelectItem value="annual">Annual</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div>
            <label className="text-xs font-medium text-gray-600 mb-1 block">Paid By</label>
            <Select value={form.paidBy || 'business'} onValueChange={v => setForm({ ...form, paidBy: v })}>
              <SelectTrigger className="h-8 text-sm">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="business">Employing Business</SelectItem>
                {isForClient && (
                  <SelectItem value="host_client">Host Client</SelectItem>
                )}
              </SelectContent>
            </Select>
          </div>
          <div className="col-span-2 flex items-end">
            <div className="flex items-center gap-2 h-8">
              <Switch checked={form.isActive} onCheckedChange={v => setForm({ ...form, isActive: v })} />
              <span className="text-xs text-gray-600">{form.isActive ? 'Active' : 'Inactive'}</span>
            </div>
          </div>
        </div>
        <div className="flex gap-2 pt-1">
          <Button size="sm" variant="default" onClick={handleSave} disabled={saveMutation.isPending}>
            <Save className="h-3 w-3 mr-1" />
            Save
          </Button>
          <Button size="sm" variant="outline" onClick={onCancel}>
            Cancel
          </Button>
        </div>
      </div>
    );
  };

  return (
    <div className="border border-blue-200 rounded-lg overflow-hidden">
      <button
        className="w-full flex items-center justify-between p-3 bg-blue-50 hover:bg-blue-100 transition-colors text-left"
        onClick={() => setIsOpen(!isOpen)}
      >
        <div className="flex items-center gap-2">
          <DollarSign className="h-4 w-4 text-blue-600" />
          <span className="font-semibold text-sm text-blue-900">SDP Billing Lines</span>
          <Badge variant="outline" className="text-xs text-blue-700 border-blue-300 bg-white">SDP Only</Badge>
        </div>
        {isOpen ? <ChevronUp className="h-4 w-4 text-blue-600" /> : <ChevronDown className="h-4 w-4 text-blue-600" />}
      </button>

      {isOpen && (
        <div className="p-3 space-y-3 bg-white">
          <p className="text-xs text-muted-foreground flex items-start gap-1.5">
            <Info className="h-3 w-3 mt-0.5 flex-shrink-0" />
            These billing components make up the SDP invoice to the business. They are never visible to the business.
          </p>

          {isLoading ? (
            <div className="text-sm text-muted-foreground py-2">Loading billing lines...</div>
          ) : (
            <div className="space-y-2">
              {billingLines.map((line: any) => (
                editingLine?.id === line.id ? (
                  <LineForm key={line.id} line={editingLine} onSave={l => saveMutation.mutate(l)} onCancel={() => setEditingLine(null)} />
                ) : (
                  <div key={line.id} className="flex items-center justify-between border border-gray-200 rounded-lg px-3 py-2">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm font-medium truncate">{line.description}</span>
                        <Badge variant={line.isActive ? 'default' : 'secondary'} className="text-xs flex-shrink-0">
                          {line.isActive ? 'Active' : 'Off'}
                        </Badge>
                        {line.paidBy === 'host_client' && (
                          <Badge variant="outline" className="text-[10px] flex-shrink-0 border-emerald-300 text-emerald-700 bg-emerald-50">
                            Host Client
                          </Badge>
                        )}
                      </div>
                      <div className="flex items-center gap-3 mt-0.5">
                        <span className="text-xs text-muted-foreground">
                          {line.lineType === 'percentage_of_pay' ? '% of Pay' : line.lineType === 'fixed_amount' ? 'Fixed Amount' : 'Fixed %'}
                        </span>
                        <span className="text-xs font-medium text-blue-700">
                          {line.lineType === 'fixed_amount' ? `${line.currency} ${parseFloat(line.rate || line.amount || '0').toFixed(2)}` : `${parseFloat(line.rate || '0').toFixed(1)}%`}
                        </span>
                        <span className="text-xs text-muted-foreground">
                          {line.frequency === 'per_timesheet_period' ? 'Per Period' : line.frequency === 'monthly' ? 'Monthly' : 'Annual'}
                        </span>
                      </div>
                    </div>
                    <div className="flex gap-1 flex-shrink-0 ml-2">
                      <Button size="sm" variant="ghost" className="h-7 w-7 p-0" onClick={() => setEditingLine(line)}>
                        <Edit className="h-3 w-3" />
                      </Button>
                      <Button size="sm" variant="ghost" className="h-7 w-7 p-0 text-red-500 hover:text-red-700" onClick={() => deleteMutation.mutate(line.id)} disabled={deleteMutation.isPending}>
                        <Trash2 className="h-3 w-3" />
                      </Button>
                    </div>
                  </div>
                )
              ))}
              {newLine && (
                <LineForm line={newLine} onSave={l => saveMutation.mutate(l)} onCancel={() => setNewLine(null)} />
              )}
              {billingLines.length === 0 && !newLine && (
                <p className="text-center text-sm text-muted-foreground py-4">
                  No billing lines yet. Add one below.
                </p>
              )}
            </div>
          )}

          {!newLine && (
            <Button size="sm" variant="outline" className="border-blue-300 text-blue-700 hover:bg-blue-50" onClick={() => setNewLine(defaultNewLine())}>
              <Plus className="h-3 w-3 mr-1" />
              Add Billing Line
            </Button>
          )}
        </div>
      )}
    </div>
  );
}

function SdpRemunerationPanel({ contract }: { contract: any }) {
  const { toast } = useToast();
  const [isOpen, setIsOpen] = useState(false);
  const [editingLine, setEditingLine] = useState<any>(null);
  const [newLine, setNewLine] = useState<any>(null);
  const [newPayItemContext, setNewPayItemContext] = useState<{ onCreated: (item: any) => void } | null>(null);
  const contractId = contract.id;
  const isSalary = contract.rateType === 'annual';
  const ctcValue = parseFloat(contract.totalPackageValue || contract.rate || '0');

  const { data: remunLines = [], isLoading } = useQuery<any[]>({
    queryKey: ['/api/contracts', contractId, 'remuneration-lines'],
    queryFn: async () => {
      const res = await apiRequest('GET', `/api/contracts/${contractId}/remuneration-lines`);
      return res.json();
    },
    enabled: isOpen,
  });

  const { data: rateLines = [] } = useQuery<any[]>({
    queryKey: ['/api/contracts', contractId, 'rate-lines'],
    queryFn: async () => {
      const res = await apiRequest('GET', `/api/contracts/${contractId}/rate-lines`);
      return res.json();
    },
    enabled: isOpen,
  });

  const { data: payItems = [] } = useQuery<any[]>({
    queryKey: ['/api/pay-items', { countryId: contract.countryId || null }],
    queryFn: async () => {
      const url = contract.countryId
        ? `/api/pay-items?countryId=${encodeURIComponent(contract.countryId)}`
        : '/api/pay-items';
      const res = await apiRequest('GET', url);
      return res.json();
    },
    enabled: isOpen,
  });

  // Server already filters by country (own + global). Belt-and-braces drop inactive ones too.
  const visiblePayItems = useMemo(
    () => (payItems || []).filter((pi: any) => pi.isActive !== false),
    [payItems]
  );
  const payItemById = useMemo(() => {
    const m = new Map<string, any>();
    for (const pi of payItems || []) m.set(pi.id, pi);
    return m;
  }, [payItems]);

  const refreshContractCaches = () => {
    queryClient.invalidateQueries({ queryKey: ['/api/contracts', contractId, 'remuneration-lines'] });
    // Also refresh the parent contracts list so the card's remunerationLines preview updates
    queryClient.invalidateQueries({ queryKey: ['/api/contracts'] });
    queryClient.invalidateQueries({ queryKey: ['/api/contracts/business'] });
  };

  const saveMutation = useMutation({
    mutationFn: async (line: any) => {
      if (line.id) {
        const res = await apiRequest('PATCH', `/api/contracts/${contractId}/remuneration-lines/${line.id}`, line);
        return res.json();
      }
      const res = await apiRequest('POST', `/api/contracts/${contractId}/remuneration-lines`, line);
      return res.json();
    },
    onSuccess: () => {
      refreshContractCaches();
      setEditingLine(null);
      setNewLine(null);
      toast({ title: "Saved", description: "Remuneration line saved." });
    },
    onError: (e: any) => toast({ title: "Error", description: e.message, variant: "destructive" }),
  });

  const deleteMutation = useMutation({
    mutationFn: async (lineId: string) => {
      await apiRequest('DELETE', `/api/contracts/${contractId}/remuneration-lines/${lineId}`);
    },
    onSuccess: () => {
      refreshContractCaches();
      toast({ title: "Deleted", description: "Remuneration line removed." });
    },
    onError: (e: any) => toast({ title: "Error", description: e.message, variant: "destructive" }),
  });

  const autoPopulate = async () => {
    if (isSalary) return;
    if (contract.rateStructure === 'multiple' && rateLines.length > 0) {
      for (const rl of rateLines) {
        await saveMutation.mutateAsync({
          type: 'base_salary',
          description: rl.projectName || 'Base Rate',
          amount: rl.rate,
          frequency: contract.rateType || 'hourly',
          paymentTrigger: 'timesheet_period',
        });
      }
    } else {
      await saveMutation.mutateAsync({
        type: 'base_salary',
        description: contract.rateType === 'hourly' ? 'Base Hourly Rate' : 'Base Daily Rate',
        amount: contract.rate,
        frequency: contract.rateType || 'hourly',
        paymentTrigger: 'timesheet_period',
      });
    }
  };

  const linesTotal = remunLines.reduce((sum: number, l: any) => sum + parseFloat(l.amount || '0'), 0);
  const ctcMatch = isSalary && Math.abs(linesTotal - ctcValue) < 0.01;
  const ctcMismatch = isSalary && remunLines.length > 0 && !ctcMatch;

  const typeLabels: Record<string, string> = { base_salary: 'Base Salary/Rate', allowance: 'Allowance', bonus: 'Bonus', commission: 'Commission', overtime: 'Overtime', other: 'Other' };
  const freqLabels: Record<string, string> = { annual: 'Annual', monthly: 'Monthly', hourly: 'Hourly', daily: 'Daily', per_occurrence: 'Per Occurrence' };
  const triggerLabels: Record<string, string> = { scheduled: 'Scheduled', timesheet_period: 'Per Timesheet', event_triggered: 'Event' };

  const LineForm = ({ line, onSave, onCancel }: { line: any; onSave: (l: any) => void; onCancel: () => void }) => {
    const [form, setForm] = useState({ ...line });
    const [validationError, setValidationError] = useState('');
    const selectedPayItem = form.payItemId ? payItemById.get(form.payItemId) : null;
    const handleSave = () => {
      if (!form.payItemId) {
        setValidationError('Pay Item is required');
        return;
      }
      if (!form.amount && form.amount !== 0) {
        setValidationError('Amount is required');
        return;
      }
      setValidationError('');
      const payload: any = {
        ...form,
        // legacy columns are derived from the pay item; keep description in sync for older email/templates that read it
        description: selectedPayItem?.name ?? form.description ?? '',
        type: null,
      };
      onSave(payload);
    };
    return (
      <div className="border border-green-200 rounded-lg p-3 bg-green-50 space-y-3">
        {validationError && (
          <p className="text-xs text-red-600 bg-red-50 border border-red-200 rounded px-2 py-1">{validationError}</p>
        )}
        <div className="grid grid-cols-2 gap-3">
          <div className="col-span-2">
            <label className="text-xs font-medium text-gray-600 mb-1 block">Pay Item</label>
            <div className="flex gap-2">
              <Select
                value={form.payItemId || ''}
                onValueChange={v => {
                  const pi = payItemById.get(v);
                  setForm({
                    ...form,
                    payItemId: v,
                    amount: form.amount || pi?.defaultAmount || '',
                    frequency: form.frequency || pi?.defaultFrequency || (isSalary ? 'annual' : (contract.rateType || 'hourly')),
                    paymentTrigger: form.paymentTrigger || pi?.defaultPaymentTrigger || 'scheduled',
                  });
                  setValidationError('');
                }}
              >
                <SelectTrigger className="h-8 text-sm flex-1">
                  <SelectValue placeholder="Select a Pay Item" />
                </SelectTrigger>
                <SelectContent>
                  {visiblePayItems.length === 0 ? (
                    <div className="px-2 py-1.5 text-xs text-muted-foreground">No Pay Items yet — create one</div>
                  ) : (
                    visiblePayItems.map((pi: any) => (
                      <SelectItem key={pi.id} value={pi.id}>
                        {pi.name}
                        {pi.businessId === null ? ' (Global)' : ''}
                      </SelectItem>
                    ))
                  )}
                </SelectContent>
              </Select>
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-8 border-green-300 text-green-700 hover:bg-green-50"
                onClick={() => setNewPayItemContext({
                  onCreated: (created) => {
                    setForm((f: any) => ({
                      ...f,
                      payItemId: created.id,
                      amount: f.amount || created.defaultAmount || '',
                      frequency: f.frequency || created.defaultFrequency || (isSalary ? 'annual' : (contract.rateType || 'hourly')),
                      paymentTrigger: f.paymentTrigger || created.defaultPaymentTrigger || 'scheduled',
                    }));
                  },
                })}
              >
                <Plus className="h-3 w-3 mr-1" /> New
              </Button>
            </div>
          </div>
          <div>
            <label className="text-xs font-medium text-gray-600 mb-1 block">Amount</label>
            <Input value={form.amount} onChange={e => { setForm({ ...form, amount: e.target.value }); setValidationError(''); }} placeholder={selectedPayItem?.defaultAmount || '0.00'} type="number" step="0.01" className="h-8 text-sm" />
          </div>
          <div>
            <label className="text-xs font-medium text-gray-600 mb-1 block">Frequency</label>
            <Select value={form.frequency || ''} onValueChange={v => setForm({ ...form, frequency: v })}>
              <SelectTrigger className="h-8 text-sm">
                <SelectValue placeholder={selectedPayItem?.defaultFrequency || 'Select'} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="annual">Annual</SelectItem>
                <SelectItem value="monthly">Monthly</SelectItem>
                <SelectItem value="hourly">Hourly</SelectItem>
                <SelectItem value="daily">Daily</SelectItem>
                <SelectItem value="per_occurrence">Per Occurrence</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div>
            <label className="text-xs font-medium text-gray-600 mb-1 block">Payment Trigger</label>
            <Select value={form.paymentTrigger || ''} onValueChange={v => setForm({ ...form, paymentTrigger: v })}>
              <SelectTrigger className="h-8 text-sm">
                <SelectValue placeholder={selectedPayItem?.defaultPaymentTrigger || 'Select'} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="scheduled">Scheduled</SelectItem>
                <SelectItem value="timesheet_period">Per Timesheet</SelectItem>
                <SelectItem value="event_triggered">Event</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
        <div className="flex gap-2 pt-1">
          <Button size="sm" variant="default" onClick={handleSave} disabled={saveMutation.isPending}>
            <Save className="h-3 w-3 mr-1" />
            Save
          </Button>
          <Button size="sm" variant="outline" onClick={onCancel}>
            Cancel
          </Button>
        </div>
      </div>
    );
  };

  return (
    <div className="border border-green-200 rounded-lg overflow-hidden">
      <button
        className="w-full flex items-center justify-between p-3 bg-green-50 hover:bg-green-100 transition-colors text-left"
        onClick={() => setIsOpen(!isOpen)}
      >
        <div className="flex items-center gap-2">
          <DollarSign className="h-4 w-4 text-green-700" />
          <span className="font-semibold text-sm text-green-900">Remuneration Lines</span>
          <Badge variant="outline" className="text-xs text-green-700 border-green-300 bg-white">SDP Only</Badge>
          {isSalary && (
            <span className="text-xs text-green-700">CTC: {contract.currency} {contract.totalPackageValue || contract.rate}</span>
          )}
        </div>
        {isOpen ? <ChevronUp className="h-4 w-4 text-green-700" /> : <ChevronDown className="h-4 w-4 text-green-700" />}
      </button>

      {isOpen && (
        <div className="p-3 space-y-3 bg-white">
          {isSalary && (
            <div className="p-2 bg-amber-50 border border-amber-200 rounded text-xs text-amber-800">
              <strong>Total Package (CTC): {contract.currency} {(ctcValue).toLocaleString()}</strong>
              {remunLines.length > 0 && (
                <span className={`ml-2 font-medium ${ctcMatch ? 'text-green-700' : 'text-red-600'}`}>
                  Lines total: {contract.currency} {linesTotal.toLocaleString()} {ctcMatch ? 'Matches CTC' : `— ${(ctcValue - linesTotal).toLocaleString()} remaining`}
                </span>
              )}
            </div>
          )}
          {ctcMismatch && (
            <div className="p-2 bg-red-50 border border-red-200 rounded text-xs text-red-700 font-medium">
              Warning: Lines total {contract.currency} {linesTotal.toLocaleString()} — must equal CTC of {contract.currency} {ctcValue.toLocaleString()}
            </div>
          )}

          {isLoading ? (
            <Loader fullPage label="Loading remuneration lines" />
          ) : (
            <div className="space-y-2">
              {remunLines.map((line: any) => {
                const pi = line.payItemId ? payItemById.get(line.payItemId) : null;
                const displayName = pi?.name || line.description || 'Untitled';
                const legacyTypeLabel = line.type ? (typeLabels[line.type] || (line.type || '').replace(/_/g, ' ')) : null;
                return editingLine?.id === line.id ? (
                  <LineForm key={line.id} line={editingLine} onSave={l => saveMutation.mutate(l)} onCancel={() => setEditingLine(null)} />
                ) : (
                  <div key={line.id} className="flex items-center justify-between border border-gray-200 rounded-lg px-3 py-2">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-medium truncate">{displayName}</span>
                        {legacyTypeLabel && (
                          <Badge variant="outline" className="text-xs flex-shrink-0 capitalize">{legacyTypeLabel}</Badge>
                        )}
                      </div>
                      <div className="flex items-center gap-3 mt-0.5">
                        <span className="text-xs font-medium text-green-700">
                          {contract.currency} {parseFloat(line.amount || '0').toLocaleString()}
                        </span>
                      </div>
                    </div>
                    <div className="flex gap-1 flex-shrink-0 ml-2">
                      <Button size="sm" variant="ghost" className="h-7 w-7 p-0" onClick={() => setEditingLine(line)}><Edit className="h-3 w-3" /></Button>
                      <Button size="sm" variant="ghost" className="h-7 w-7 p-0 text-red-600 hover:text-red-700" onClick={() => deleteMutation.mutate(line.id)} disabled={deleteMutation.isPending}><Trash2 className="h-3 w-3" /></Button>
                    </div>
                  </div>
                );
              })}
              {newLine && (
                <LineForm line={newLine} onSave={l => saveMutation.mutate(l)} onCancel={() => setNewLine(null)} />
              )}
              {remunLines.length === 0 && !newLine && (
                <p className="text-center text-sm text-muted-foreground py-4">
                  No remuneration lines yet. {!isSalary && 'Use Auto-populate or add manually.'}
                </p>
              )}
            </div>
          )}

          <div className="flex gap-2">
            {!isSalary && !newLine && remunLines.length === 0 && (
              <Button size="sm" variant="outline" className="border-green-300 text-green-700 hover:bg-green-50" onClick={autoPopulate} disabled={saveMutation.isPending}>
                <Plus className="h-3 w-3 mr-1" />
                Auto-populate from Rate{contract.rateStructure === 'multiple' ? ' Lines' : ''}
              </Button>
            )}
            {!newLine && (
              <Button size="sm" variant="outline" className="border-green-300 text-green-700 hover:bg-green-50" onClick={() => setNewLine({ payItemId: '', amount: '', frequency: '', paymentTrigger: '' })}>
                <Plus className="h-3 w-3 mr-1" />
                Add Line
              </Button>
            )}
          </div>
        </div>
      )}

      {newPayItemContext && (
        <NewPayItemDialog
          open={!!newPayItemContext}
          defaultCountryId={contract.countryId}
          onOpenChange={(open) => { if (!open) setNewPayItemContext(null); }}
          onCreated={(item) => {
            newPayItemContext.onCreated(item);
            setNewPayItemContext(null);
          }}
        />
      )}
    </div>
  );
}

// Audit log of contract field edits. Renders the latest changes (worker rate,
// client billing rate, etc.) with old → new values, who changed it, and when.
// Useful after renegotiation to see what was modified before re-issuing.
// SDP Billing Terms acceptance for contracts where SDP is the billing entity
// (Billing Agent / Auto Invoice). Shown to SDP and the employing business.
// A contract whose terms were skipped shows a pending reminder with "Accept now"
// (business user: in app; SDP: offline record) that POSTs the acceptance.
function ContractBillingTermsPanel({ contractId, billingMode, isForClient, businessId, businessName, countryId, canAccept, acceptMode }: {
  contractId: string;
  billingMode?: string | null;
  isForClient?: boolean | null;
  businessId?: string;
  businessName?: string;
  countryId?: string;
  canAccept: boolean;
  acceptMode: 'in_app' | 'sdp_offline';
}) {
  const [viewOpen, setViewOpen] = useState(false);
  const [acceptOpen, setAcceptOpen] = useState(false);
  const [docLoading, setDocLoading] = useState(false);
  const { toast } = useToast();
  const required = requiresBillingTerms(billingMode, isForClient);
  const acceptanceKey = `/api/contracts/${contractId}/billing-terms-acceptance`;
  const { data, isLoading } = useQuery<{ acceptance: BillingTermsAcceptanceView | null }>({
    queryKey: [acceptanceKey],
  });
  const acceptance = data?.acceptance ?? null;
  const acceptMutation = useMutation({
    mutationFn: async (payload: BillingTermsAcceptanceInput) => {
      const res = await apiRequest("POST", acceptanceKey, { billingTermsAcceptance: payload });
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [acceptanceKey] });
      queryClient.invalidateQueries({ predicate: (q) => typeof q.queryKey[0] === 'string' && q.queryKey[0].startsWith('/api/contracts') });
      toast({ title: "Billing terms accepted", description: "The acceptance has been recorded on this contract." });
    },
    onError: (err) => {
      queryClient.invalidateQueries({ queryKey: [acceptanceKey] });
      toast({ title: "Couldn't record the acceptance", description: extractApiErrorMessage(err, "Please try again."), variant: "destructive" });
    },
  });
  if (!required && !acceptance) return null;

  const openDocument = async () => {
    setDocLoading(true);
    try {
      const res = await apiRequest("GET", `/api/contracts/${contractId}/billing-terms-acceptance/document-url`);
      const { url } = await res.json();
      window.open(url, "_blank", "noopener");
    } catch (err) {
      toast({ title: "Couldn't open the document", description: extractApiErrorMessage(err, "Please try again."), variant: "destructive" });
    } finally {
      setDocLoading(false);
    }
  };

  return (
    <div className="border rounded-lg overflow-hidden" data-testid="panel-billing-terms">
      <div className="px-4 py-2 bg-secondary-50 border-b flex items-center justify-between">
        <p className="text-xs font-semibold uppercase tracking-wide text-secondary-700">SDP Billing Terms</p>
        {acceptance ? (
          <Badge className="bg-green-100 text-green-800 hover:bg-green-100">Accepted v{acceptance.termsVersionNumber}</Badge>
        ) : !isLoading && required ? (
          <Badge className="bg-amber-100 text-amber-800 hover:bg-amber-100" data-testid="badge-billing-terms-pending">Terms pending</Badge>
        ) : null}
      </div>
      <div className="p-4 text-sm">
        {isLoading ? (
          <p className="text-muted-foreground">Loading…</p>
        ) : !acceptance ? (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-amber-200 bg-amber-50 px-3 py-2" data-testid="text-billing-terms-none">
            <span className="flex items-center gap-2 text-amber-800">
              <AlertCircle className="h-4 w-4 shrink-0" />
              Billing terms not accepted yet. SDP acts as the billing entity for this contract, so the business should accept SDP's billing terms.
            </span>
            {canAccept && (
              <Button type="button" size="sm" onClick={() => setAcceptOpen(true)} disabled={acceptMutation.isPending} data-testid="button-billing-terms-accept-now">
                {acceptMode === 'sdp_offline' ? 'Record acceptance' : 'Accept now'}
              </Button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <p className="text-xs text-muted-foreground">Method</p>
              <p className="font-medium">{acceptance.method === 'in_app' ? 'Accepted in the app' : 'Signed offline, recorded by SDP'}</p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Accepted by</p>
              <p className="font-medium">
                {acceptance.method === 'in_app' ? (acceptance.acceptedByName ?? '—') : (acceptance.signerName ?? '—')}
                {acceptance.signerEmail ? <span className="text-muted-foreground"> ({acceptance.signerEmail})</span> : null}
              </p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Accepted on</p>
              <p className="font-medium">{new Date(acceptance.acceptedAt).toLocaleDateString()}</p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Recorded by</p>
              <p className="font-medium">{acceptance.recordedByName ?? '—'}</p>
            </div>
            <div className="md:col-span-2 flex flex-wrap gap-2 pt-1">
              <Button type="button" variant="outline" size="sm" onClick={() => setViewOpen(true)} data-testid="button-billing-terms-view-text">
                <FileText className="h-4 w-4 mr-1" /> View terms text
              </Button>
              {acceptance.hasSignedDocument && (
                <Button type="button" variant="outline" size="sm" onClick={openDocument} disabled={docLoading} data-testid="button-billing-terms-document">
                  <ExternalLink className="h-4 w-4 mr-1" /> Signed agreement
                </Button>
              )}
            </div>
          </div>
        )}
      </div>
      <BillingTermsDialog open={viewOpen} onOpenChange={setViewOpen} mode="read_only" existingAcceptance={acceptance} contractId={contractId} />
      <BillingTermsDialog
        open={acceptOpen}
        onOpenChange={setAcceptOpen}
        mode={acceptMode}
        businessId={acceptMode === 'sdp_offline' ? businessId : undefined}
        countryId={countryId}
        businessName={businessName}
        onAccepted={(payload) => acceptMutation.mutate(payload)}
      />
    </div>
  );
}

function ContractChangeHistoryPanel({ contractId }: { contractId: string }) {
  const { data, isLoading } = useQuery<{ items: any[] }>({
    queryKey: [`/api/contracts/${contractId}/change-log`],
  });

  const items = data?.items ?? [];

  if (isLoading) {
    return (
      <div className="border rounded-lg overflow-hidden">
        <div className="px-4 py-2 bg-secondary-50 border-b">
          <p className="text-xs font-semibold uppercase tracking-wide text-secondary-700">Change History</p>
        </div>
        <div className="p-4 text-sm text-muted-foreground">Loading change history…</div>
      </div>
    );
  }

  if (items.length === 0) return null;

  // Group consecutive rows that share the same changedAt + changedBy so the
  // UI shows one "edit event" per row with its field changes nested under it.
  const groups: Array<{ changedAt: string; changedBy: string; rows: any[] }> = [];
  for (const row of items) {
    const last = groups[groups.length - 1];
    if (last && last.changedAt === row.changedAt && last.changedBy === row.changedByName) {
      last.rows.push(row);
    } else {
      groups.push({ changedAt: row.changedAt, changedBy: row.changedByName, rows: [row] });
    }
  }

  return (
    <div className="border rounded-lg overflow-hidden">
      <div className="px-4 py-2 bg-secondary-50 border-b flex items-center justify-between">
        <p className="text-xs font-semibold uppercase tracking-wide text-secondary-700">Change History</p>
        <span className="text-xs text-muted-foreground">{items.length} change{items.length === 1 ? '' : 's'}</span>
      </div>
      <div className="divide-y">
        {groups.map((g, gi) => (
          <div key={gi} className="p-4 space-y-2">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span><span className="font-medium text-secondary-700">{g.changedBy}</span> made {g.rows.length} change{g.rows.length === 1 ? '' : 's'}</span>
              <span>{new Date(g.changedAt).toLocaleString()}</span>
            </div>
            <ul className="space-y-1">
              {g.rows.map((r) => (
                <li key={r.id} className="text-sm flex flex-wrap items-center gap-1.5">
                  <span className="font-medium text-secondary-800">{r.fieldLabel}:</span>
                  <span className="px-1.5 py-0.5 bg-red-50 text-red-700 rounded text-xs line-through">
                    {r.oldValue ?? '—'}
                  </span>
                  <span className="text-secondary-400">→</span>
                  <span className="px-1.5 py-0.5 bg-green-50 text-green-700 rounded text-xs">
                    {r.newValue ?? '—'}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </div>
  );
}

function NewPayItemDialog({
  open,
  onOpenChange,
  onCreated,
  defaultCountryId,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated: (item: any) => void;
  defaultCountryId?: string;
}) {
  const { toast } = useToast();
  const [form, setForm] = useState<any>({
    name: '',
    type: 'earnings',
    countryId: defaultCountryId || null,
    defaultAmount: '',
    defaultFrequency: '',
    defaultPaymentTrigger: '',
  });

  const { data: countries = [] } = useQuery<any[]>({
    queryKey: ['/api/countries'],
    queryFn: async () => (await apiRequest('GET', '/api/countries')).json(),
  });

  const createMutation = useMutation({
    mutationFn: async (payload: any) => {
      const res = await apiRequest('POST', '/api/pay-items', payload);
      return res.json();
    },
    onSuccess: (created) => {
      queryClient.invalidateQueries({ queryKey: ['/api/pay-items'] });
      toast({ title: 'Pay Item created', description: created.name });
      onCreated(created);
    },
    onError: (e: any) => toast({ title: 'Failed to create Pay Item', description: e.message, variant: 'destructive' }),
  });

  const handleSave = () => {
    if (!form.name?.trim()) {
      toast({ title: 'Name required', variant: 'destructive' });
      return;
    }
    const payload: any = {
      name: form.name.trim(),
      type: form.type,
      countryId: form.countryId || null,
      defaultAmount: form.defaultAmount === '' ? null : form.defaultAmount,
      defaultFrequency: form.defaultFrequency || null,
      defaultPaymentTrigger: form.defaultPaymentTrigger || null,
    };
    createMutation.mutate(payload);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>New Pay Item</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <div>
            <label className="text-xs font-medium text-gray-600 mb-1 block">Pay Item</label>
            <Input value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} placeholder="e.g. Superannuation" className="h-9 text-sm" />
          </div>
          <div>
            <label className="text-xs font-medium text-gray-600 mb-1 block">Country</label>
            <Select value={form.countryId || 'all'} onValueChange={v => setForm({ ...form, countryId: v === 'all' ? null : v })}>
              <SelectTrigger className="h-9 text-sm"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Countries</SelectItem>
                {countries.map((c: any) => (
                  <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <label className="text-xs font-medium text-gray-600 mb-1 block">Type</label>
            <Select value={form.type} onValueChange={v => setForm({ ...form, type: v })}>
              <SelectTrigger className="h-9 text-sm"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="earnings">Earnings</SelectItem>
                <SelectItem value="discretionary_earnings">Discretionary Earnings</SelectItem>
                <SelectItem value="addition_before_tax">Addition Before Tax</SelectItem>
                <SelectItem value="deduction_before_tax">Deduction Before Tax</SelectItem>
                <SelectItem value="addition_after_tax">Addition After Tax</SelectItem>
                <SelectItem value="deduction_after_tax">Deduction After Tax</SelectItem>
                <SelectItem value="retirement_benefits">Retirement Benefits</SelectItem>
              </SelectContent>
            </Select>
          </div>
          {/* Optional Pay Item defaults — set per contract instead of on the Pay Item itself
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-medium text-gray-600 mb-1 block">Default Amount</label>
              <Input value={form.defaultAmount} onChange={e => setForm({ ...form, defaultAmount: e.target.value })} placeholder="Optional" type="number" step="0.01" className="h-9 text-sm" />
            </div>
            <div>
              <label className="text-xs font-medium text-gray-600 mb-1 block">Pay Frequency</label>
              <Select value={form.defaultFrequency || ''} onValueChange={v => setForm({ ...form, defaultFrequency: v })}>
                <SelectTrigger className="h-9 text-sm"><SelectValue placeholder="Optional" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="annual">Annual</SelectItem>
                  <SelectItem value="monthly">Monthly</SelectItem>
                  <SelectItem value="hourly">Hourly</SelectItem>
                  <SelectItem value="daily">Daily</SelectItem>
                  <SelectItem value="per_occurrence">Per Occurrence</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="col-span-2">
              <label className="text-xs font-medium text-gray-600 mb-1 block">Pay Trigger</label>
              <Select value={form.defaultPaymentTrigger || ''} onValueChange={v => setForm({ ...form, defaultPaymentTrigger: v })}>
                <SelectTrigger className="h-9 text-sm"><SelectValue placeholder="Optional" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="scheduled">Scheduled</SelectItem>
                  <SelectItem value="timesheet_period">Per Timesheet</SelectItem>
                  <SelectItem value="event_triggered">Event</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          */}
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button onClick={handleSave} disabled={createMutation.isPending}>
              {createMutation.isPending ? 'Creating...' : 'Create Pay Item'}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

// Who may see a contract's billing rate, and what to call it. Customer work: the
// client's rate, hidden from the worker. Internal work: what SDP charges the
// business, which only SDP sees (same as billing lines).
function getBilledRateLabel(contract: { isForClient?: boolean | null }, userType?: string): 'Client' | 'Business' | null {
  if (contract.isForClient) return userType === 'worker' ? null : 'Client';
  return userType === 'sdp_internal' ? 'Business' : null;
}

// Read-only display of project rate lines on a multi-rate contract
function ContractRateLinesPanel({ contractId, currency, rateType, billedRateLabel }: { contractId: string; currency?: string; rateType?: string; billedRateLabel?: string | null }) {
  const { data: rateLines = [], isLoading } = useQuery<any[]>({
    queryKey: ['/api/contracts', contractId, 'rate-lines'],
    queryFn: async () => {
      const res = await apiRequest('GET', `/api/contracts/${contractId}/rate-lines`);
      return res.json();
    },
    enabled: !!contractId,
  });

  if (isLoading) {
    return (
      <div className="p-4">
        <Loader fullPage size="sm" label="Loading project rate lines" />
      </div>
    );
  }
  if (!rateLines || rateLines.length === 0) {
    return <div className="text-xs text-muted-foreground p-3">No project rate lines defined.</div>;
  }

  const unit = rateType === 'daily' ? '/day' : rateType === 'hourly' ? '/hour' : '';
  return (
    <div className="divide-y divide-secondary-200/60">
      {rateLines.map((rl: any) => (
        <div key={rl.id} className="flex items-center justify-between gap-3 px-4 py-2.5">
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2">
              <span className="text-sm font-medium text-secondary-900 truncate">{rl.projectName || 'Standard Rate'}</span>
              {rl.isDefault && <Badge variant="outline" className="text-[10px] h-4 px-1.5">Default</Badge>}
              {rl.projectCode && <span className="text-[10px] text-muted-foreground">[{rl.projectCode}]</span>}
            </div>
            {rl.description && <div className="text-xs text-muted-foreground truncate">{rl.description}</div>}
          </div>
          <div className="text-right flex-shrink-0">
            <div className="text-sm font-semibold text-primary-700 tabular-nums">
              {rl.currency || currency} {parseFloat(rl.rate || '0').toFixed(2)}{unit}
            </div>
            {billedRateLabel && rl.clientRate && parseFloat(rl.clientRate) > 0 && (
              <div className="text-[11px] text-muted-foreground">
                {billedRateLabel}: {rl.currency || currency} {parseFloat(rl.clientRate).toFixed(2)}{unit}
              </div>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}

// Read-only display of tier discounts on a client-work contract
function ContractTierDiscountsPanel({ contractId, startDate }: { contractId: string; startDate?: string }) {
  const { data: tiers = [], isLoading, isError } = useQuery<any[]>({
    queryKey: ['/api/contracts', contractId, 'tier-discounts'],
    queryFn: async () => {
      const res = await apiRequest('GET', `/api/contracts/${contractId}/tier-discounts`);
      return res.json();
    },
    enabled: !!contractId,
    retry: false,
  });

  if (isLoading) {
    return (
      <div className="p-4">
        <Loader fullPage size="sm" label="Loading tier discounts" />
      </div>
    );
  }
  if (isError || !tiers || tiers.length === 0) {
    return <div className="text-xs text-muted-foreground p-3">No tier discounts defined.</div>;
  }

  const now = new Date();
  const effDate = (months: number): Date | null => {
    if (!startDate) return null;
    const d = new Date(startDate);
    if (isNaN(d.getTime())) return null;
    d.setMonth(d.getMonth() + Number(months));
    return d;
  };

  return (
    <div className="divide-y divide-secondary-200/60">
      {tiers.map((t: any) => {
        const eff = effDate(t.monthsAfterStart);
        return (
          <div key={t.id} className="flex items-center justify-between gap-3 px-4 py-2.5">
            <div className="flex items-center gap-2">
              <span className="text-sm font-medium text-secondary-900">After {t.monthsAfterStart} months</span>
              {eff && <span className="text-[11px] text-muted-foreground">from {eff.toISOString().split('T')[0]}</span>}
              {eff && eff <= now && <Badge variant="outline" className="text-[10px] h-4 px-1.5">Active</Badge>}
            </div>
            <div className="text-sm font-semibold text-primary-700 tabular-nums">
              −{parseFloat(t.discountPercent).toFixed(2)}%
            </div>
          </div>
        );
      })}
    </div>
  );
}

export default function ContractsPage() {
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
    pending_sdp_review: "pending_sdp_review",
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
  const { data: contractListData, isLoading: isLoadingContracts } = useQuery<{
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

  // "View Details" (card) / "View" (list) with the quick-actions menu attached
  // as a split button: one joined control, main action on the left, menu on
  // the right. Plain function, not a component (see root CLAUDE.md).
  const renderViewWithActions = (contract: any, opts: { fullWidth: boolean; label: string; testId: string }) => {
    const withActions = CONTRACT_QUICK_ACTIONS_ENABLED && canUseContractActions(user as any, contract);
    return (
      <div className={opts.fullWidth ? 'flex w-full' : 'inline-flex'}>
        <Button
          variant="outline"
          size="sm"
          className={[opts.fullWidth ? 'flex-1' : '', withActions ? 'rounded-r-none border-r-0' : ''].filter(Boolean).join(' ')}
          onClick={() => {
            setSelectedContract(contract);
            setShowContractDetails(true);
          }}
          data-testid={opts.testId}
        >
          <FileText className={opts.fullWidth ? 'mr-2 h-4 w-4' : 'mr-1 h-3 w-3'} />
          {opts.label}
        </Button>
        {withActions && (
          <ContractActionsMenu
            contract={contract}
            className="rounded-l-none px-2.5"
            onConfirmClient={(c) => openQuickAction(c, 'confirm')}
            onRenew={(c) => openQuickAction(c, 'renew')}
            onExtend={(c) => openQuickAction(c, 'extend')}
            onDelete={(c) => setDeleteTarget(c)}
          />
        )}
      </div>
    );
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

  // Render login redirect without early return
  if (!isLoading && !isAuthenticated) {
    return (
      <div className="flex h-screen bg-gray-50">
        <div className="flex-1 flex items-center justify-center">
          <div className="text-center">
            <h1 className="text-2xl font-semibold mb-4">Authentication Required</h1>
            <p className="text-muted-foreground mb-4">Please log in to access contracts.</p>
            <button 
              onClick={() => window.location.href = '/login'}
              className="px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700"
            >
              Go to Login
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Show the full-page loader only for the very first load. Subsequent
  // refetches (filter/search/sort/page changes) are handled by
  // placeholderData: keepPreviousData so the page renders in place and the
  // search input keeps focus.
  if (isLoading || (isLoadingContracts && !contractListData)) {
    return <PageLoader label="Loading contracts" />;
  }

  return (
    <div className="p-6 space-y-6">
          {/* Filters and Actions */}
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
                        <SelectItem value="pending_sdp_review">Pending Review</SelectItem>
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

          {/* Contracts Display - Card or List View */}
          {viewMode === 'card' ? (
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
                          onClick={() => setLocation(`${getSigningVocabulary((contract as any).signingMode).publicRoute}/${(contract as any).signingToken}`)}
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
          ) : (
            /* List View */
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
          )}

          <DataPagination
            page={contractsPage}
            totalPages={totalContractPages}
            totalItems={totalContracts}
            pageSize={CONTRACTS_PAGE_SIZE}
            onPageChange={setContractsPage}
            label="contracts"
          />

          {/* Contract Wizard Modal - Same as Dashboard */}
          <ContractWizardModal
        open={showContractWizard}
        onOpenChange={(open) => {
          setShowContractWizard(open);
          if (!open) {
            setIsEditingContract(false);
            setSelectedContract(null);
            setPreselectedWorkerId(undefined);
          }
        }}
        workers={workers}
        countries={countries}
        editMode={isEditingContract}
        existingContract={isEditingContract ? selectedContract : null}
        preselectedWorkerId={preselectedWorkerId}
      />

      {/* AI Contract Chat Modal */}
      <AiContractChatModal
        open={showAiContractChat}
        onOpenChange={setShowAiContractChat}
      />

      <BusinessProfileRequiredDialog open={showProfileRequired} onOpenChange={setShowProfileRequired} />

      {/* Contract quick actions (triple-dot menu beside View Details) */}
      <HostClientConfirmationDialog open={activeAction === 'confirm'} onOpenChange={closeQuickAction} contract={actionContract} />
      <ContractRenewalDialog
        open={activeAction === 'renew'}
        onOpenChange={closeQuickAction}
        contract={actionContract}
        onCreated={(created) => {
          // The new contract is the newest row: show page 1 sorted by date and
          // open its details once the refreshed list has it.
          setFilterStatus('all');
          setFilterBusiness('all');
          setSortBy('date');
          setContractsPage(1);
          setShowContractDetails(false);
          setPendingOpenContractId(created?.id ?? null);
        }}
      />
      <ContractExtendDialog open={activeAction === 'extend'} onOpenChange={closeQuickAction} contract={actionContract} />
      <RecordAcknowledgmentDialog
        open={!!acknowledgeTarget}
        onOpenChange={(open) => { if (!open) setAcknowledgeTarget(null); }}
        contract={acknowledgeTarget}
      />
      <DeleteContractDialog
        open={!!deleteTarget}
        onOpenChange={(open) => { if (!open) setDeleteTarget(null); }}
        contract={deleteTarget}
        onDeleted={(id) => {
          // Close the details modal and drop the snapshot, or the derived
          // selectedContract would fall back to the deleted row after the refetch.
          setShowContractDetails(false);
          setSelectedContract(null);
          if (pendingOpenContractId === id) setPendingOpenContractId(null);
        }}
      />

      {/* Contract Details Modal - Comprehensive Summary */}
      <Dialog open={showContractDetails} onOpenChange={setShowContractDetails}>
        <DialogContent className="max-w-3xl max-h-[92vh] overflow-y-auto overflow-x-hidden">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <FileText className="h-5 w-5" />
              Contract Summary
            </DialogTitle>
          </DialogHeader>
          
          {selectedContract && (
            <div className="space-y-6">
              {/* Main Contract Info */}
              <div className="text-center space-y-2">
                <h3 className="text-xl font-semibold">
                  {selectedContract.contractName || selectedContract.customRoleTitle || selectedContract.roleTitle?.title || 'Contract Role'}
                </h3>
                {selectedContract.worker && (
                  <p className="text-lg text-muted-foreground">
                    {selectedContract.worker.firstName} {selectedContract.worker.lastName} ({selectedContract.worker.email})
                  </p>
                )}
                <ContractStatusBadge contract={selectedContract} />
              </div>

              {/* Key Details Grid */}
              <div className="grid grid-cols-2 gap-4 p-4 bg-secondary-50 rounded-lg">
                <div className="text-center">
                  <p className="text-sm text-muted-foreground">Employment Type</p>
                  <p className="font-semibold">{selectedContract.employmentType?.replace(/_/g, ' ').replace(/\b\w/g, (l: string) => l.toUpperCase())}</p>
                </div>
                <div className="text-center">
                  <p className="text-sm text-muted-foreground">Country</p>
                  <p className="font-semibold">{selectedContract.country?.name}</p>
                </div>
                <div className="text-center" data-testid="detail-contract-employer">
                  <p className="text-sm text-muted-foreground">Employer</p>
                  <p className="font-semibold">
                    {(selectedContract as any).employer?.name || (selectedContract as any).country?.companyName || '—'}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {EMPLOYER_TYPE_LABEL[normaliseEmployerType((selectedContract as any).employerType)]}
                  </p>
                </div>
                {/* Rate is the worker's pay rate — hide it from the worker themselves and the host client */}
                {(user as any)?.userType !== 'worker' && (selectedContract as any)?.viewerRole !== 'host_client' && (
                  <div className="text-center">
                    <p className="text-sm text-muted-foreground">Rate</p>
                    <p className="font-semibold">
                      {selectedContract.rateType === 'annual'
                        ? `${selectedContract.currency} ${selectedContract.totalPackageValue || selectedContract.rate} / year (CTC)`
                        : `${selectedContract.currency} ${selectedContract.rate} / ${selectedContract.rateType}`}
                    </p>
                  </div>
                )}
                <div className="text-center">
                  <p className="text-sm text-muted-foreground">Duration</p>
                  <p className="font-semibold">
                    {new Date(selectedContract.startDate).toLocaleDateString()} - {selectedContract.endDate ? new Date(selectedContract.endDate).toLocaleDateString() : 'Ongoing'}
                  </p>
                </div>
                {selectedContract.business?.name && (
                  <div className="text-center">
                    <p className="text-sm text-muted-foreground">Business</p>
                    <p className="font-semibold">{selectedContract.business.name}</p>
                  </div>
                )}
                {selectedContract.isForClient && (selectedContract as any).customerBusinessName && (
                  <div className="text-center">
                    <p className="text-sm text-muted-foreground">Host Client</p>
                    <p className="font-semibold">{(selectedContract as any).customerBusinessName}</p>
                  </div>
                )}
              </div>

              {/* Renewal lineage: "Renewal of …" / "Renewed as …" */}
              <ContractLineageSection
                contract={selectedContract}
                findOnPage={(id) => allContracts.find((c: any) => c.id === id)}
                onSelect={(row) => setSelectedContract(row)}
              />

              {/* Comprehensive details — visible to all roles */}
              <div className="space-y-4">
                {/* Contract Configuration */}
                <div className="border rounded-lg overflow-hidden">
                  <div className="px-4 py-2 bg-secondary-50 border-b">
                    <p className="text-xs font-semibold uppercase tracking-wide text-secondary-700">Contract Configuration</p>
                  </div>
                  <div className="grid grid-cols-2 md:grid-cols-3 gap-4 p-4 text-sm">
                    {selectedContract.rateStructure && (
                      <div>
                        <p className="text-xs text-muted-foreground">Rate Structure</p>
                        <p className="font-medium capitalize">{String(selectedContract.rateStructure).replace(/_/g, ' ')}</p>
                      </div>
                    )}
                    {selectedContract.rateType && (
                      <div>
                        <p className="text-xs text-muted-foreground">Rate Type</p>
                        <p className="font-medium capitalize">{selectedContract.rateType}</p>
                      </div>
                    )}
                    {selectedContract.noticePeriodDays != null && (
                      <div>
                        <p className="text-xs text-muted-foreground">Notice Period</p>
                        <p className="font-medium">{selectedContract.noticePeriodDays} days</p>
                      </div>
                    )}
                    {selectedContract.requiresTimesheet !== undefined && (
                      <div>
                        <p className="text-xs text-muted-foreground">Timesheet Required</p>
                        <p className="font-medium">
                          {selectedContract.requiresTimesheet
                            ? `Yes${selectedContract.timesheetFrequency ? ` (${selectedContract.timesheetFrequency})` : ''}`
                            : 'No'}
                        </p>
                      </div>
                    )}
                    {(selectedContract as any).timesheetCalculationMethod && (
                      <div>
                        <p className="text-xs text-muted-foreground">Period Calc Method</p>
                        <p className="font-medium capitalize">{String((selectedContract as any).timesheetCalculationMethod).replace(/_/g, ' ')}</p>
                      </div>
                    )}
                    {(selectedContract as any).firstTimesheetStartDate && (
                      <div>
                        <p className="text-xs text-muted-foreground">First Timesheet Start</p>
                        <p className="font-medium">{new Date((selectedContract as any).firstTimesheetStartDate).toLocaleDateString()}</p>
                      </div>
                    )}
                    {(selectedContract as any).timesheetApproverRole && (
                      <div>
                        <p className="text-xs text-muted-foreground">Timesheet Approver</p>
                        <p className="font-medium capitalize">{String((selectedContract as any).timesheetApproverRole).replace(/_/g, ' ')}</p>
                      </div>
                    )}
                    {selectedContract.paymentScheduleType && (
                      <div>
                        <p className="text-xs text-muted-foreground">Payment Schedule</p>
                        <p className="font-medium">
                          {selectedContract.paymentScheduleType === 'days_after'
                            ? `${selectedContract.paymentDaysAfterPeriod ?? ''} days after period`
                            : selectedContract.paymentScheduleType === 'fixed_day'
                            ? `Day ${selectedContract.paymentDay ?? ''} of period`
                            : String(selectedContract.paymentScheduleType).replace(/_/g, ' ')}
                        </p>
                      </div>
                    )}
                    {selectedContract.paymentDay && (
                      <div>
                        <p className="text-xs text-muted-foreground">Payment Day</p>
                        <p className="font-medium">{selectedContract.paymentDay}</p>
                      </div>
                    )}
                    {selectedContract.paymentHolidayRule != null && (
                      <div>
                        <p className="text-xs text-muted-foreground">Holiday Rule</p>
                        <p className="font-medium">{selectedContract.paymentHolidayRule ? 'Use prior working day' : 'Pay on date'}</p>
                      </div>
                    )}
                    {(selectedContract as any).contractorCompliance != null && (selectedContract.employmentType === 'contractor' || selectedContract.employmentType === 'gig_worker') && (
                      <div>
                        <p className="text-xs text-muted-foreground">SDP Compliance Review</p>
                        <p className="font-medium">{(selectedContract as any).contractorCompliance ? 'Opted in' : 'Not opted in'}</p>
                      </div>
                    )}
                    {(selectedContract as any).createdAt && (
                      <div>
                        <p className="text-xs text-muted-foreground">Created</p>
                        <p className="font-medium">{new Date((selectedContract as any).createdAt).toLocaleDateString()}</p>
                      </div>
                    )}
                    {(selectedContract as any).updatedAt && (selectedContract as any).updatedAt !== (selectedContract as any).createdAt && (
                      <div>
                        <p className="text-xs text-muted-foreground">Last Updated</p>
                        <p className="font-medium">{new Date((selectedContract as any).updatedAt).toLocaleDateString()}</p>
                      </div>
                    )}
                  </div>
                </div>

                {/* Pay & Billing */}
                {(() => {
                  const isWorkerView = (user as any)?.userType === 'worker';
                  const isHostClientView = (selectedContract as any)?.viewerRole === 'host_client';
                  // Worker Rate (worker pay) — only SDP & employing business should see this
                  const canSeeWorkerRate = !isWorkerView && !isHostClientView;
                  // Client Billing Rate — SDP, employing business, AND host client (they're the one being billed).
                  // On internal work the same column holds what SDP charges the business: SDP only.
                  const billedRateLabel = getBilledRateLabel(selectedContract, (user as any)?.userType);
                  const rateUnit = selectedContract.rateType === 'daily' ? 'day' : selectedContract.rateType === 'hourly' ? 'hour' : selectedContract.rateType;
                  return (
                <div className="border rounded-lg overflow-hidden">
                  <div className="px-4 py-2 bg-secondary-50 border-b">
                    <p className="text-xs font-semibold uppercase tracking-wide text-secondary-700">Pay & Billing</p>
                  </div>
                  <div className="grid grid-cols-2 md:grid-cols-3 gap-4 p-4 text-sm">
                    {/* Worker Rate — shown for SDP & employing business only */}
                    {canSeeWorkerRate && selectedContract.rate && selectedContract.rateType && selectedContract.rateType !== 'annual' && (
                      <div>
                        <p className="text-xs text-muted-foreground">Worker {selectedContract.rateType === 'daily' ? 'Daily' : 'Hourly'} Rate</p>
                        <p className="font-medium">{selectedContract.currency} {parseFloat(selectedContract.rate).toFixed(2)} / {rateUnit}</p>
                      </div>
                    )}
                    {selectedContract.totalPackageValue && (
                      <div>
                        <p className="text-xs text-muted-foreground">Total Package (CTC)</p>
                        <p className="font-medium">{selectedContract.currency} {parseFloat(selectedContract.totalPackageValue).toLocaleString()}</p>
                      </div>
                    )}
                    {(selectedContract as any).billingMode && (
                      <div>
                        <p className="text-xs text-muted-foreground">Billing Mode</p>
                        <p className="font-medium capitalize">{String((selectedContract as any).billingMode).replace(/_/g, ' ')}</p>
                      </div>
                    )}
                    {(selectedContract as any).clientBillingType && (
                      <div>
                        <p className="text-xs text-muted-foreground">Client Billing Type</p>
                        <p className="font-medium capitalize">{String((selectedContract as any).clientBillingType).replace(/_/g, ' ')}</p>
                      </div>
                    )}
                    {/* Billing rate — see getBilledRateLabel for who sees it */}
                    {billedRateLabel && (selectedContract as any).customerBillingRate && (
                      <div>
                        <p className="text-xs text-muted-foreground">{billedRateLabel} Billing Rate</p>
                        <p className="font-medium">{(selectedContract as any).customerCurrency || selectedContract.currency} {parseFloat((selectedContract as any).customerBillingRate).toFixed(2)} / {(selectedContract as any).customerBillingRateType || 'hour'}</p>
                      </div>
                    )}
                    {(selectedContract as any).fixedBillingAmount && (
                      <div>
                        <p className="text-xs text-muted-foreground">Fixed Billing</p>
                        <p className="font-medium">{(selectedContract as any).customerCurrency || selectedContract.currency} {(selectedContract as any).fixedBillingAmount}{(selectedContract as any).fixedBillingFrequency ? ` / ${(selectedContract as any).fixedBillingFrequency}` : ''}</p>
                      </div>
                    )}
                    {(selectedContract as any).invoicingFrequency && (
                      <div>
                        <p className="text-xs text-muted-foreground">Invoicing Frequency</p>
                        <p className="font-medium capitalize">{(selectedContract as any).invoicingFrequency}</p>
                      </div>
                    )}
                    {(selectedContract as any).paymentTerms && (
                      <div>
                        <p className="text-xs text-muted-foreground">Payment Terms</p>
                        <p className="font-medium">Net {(selectedContract as any).paymentTerms}</p>
                      </div>
                    )}
                    {(selectedContract as any).customerCurrency && (
                      <div>
                        <p className="text-xs text-muted-foreground">Customer Currency</p>
                        <p className="font-medium">{(selectedContract as any).customerCurrency}</p>
                      </div>
                    )}
                  </div>
                </div>
                  );
                })()}

                {/* Timesheet Periods & Pay Dates — derived from the contract's frequency + payment schedule */}
                {selectedContract.requiresTimesheet && selectedContract.timesheetFrequency && selectedContract.startDate && (() => {
                  const fmt = (d: Date) => new Date(d).toLocaleDateString('en-AU', { day: '2-digit', month: 'short', year: 'numeric' });
                  let schedule: { number: number; start: Date; end: Date; payDate: Date }[] = [];
                  try {
                    schedule = generatePeriodSchedule(
                      {
                        startDate: (selectedContract as any).firstTimesheetStartDate || selectedContract.startDate,
                        endDate: selectedContract.endDate || null,
                        timesheetFrequency: selectedContract.timesheetFrequency,
                        timesheetCalculationMethod: (selectedContract as any).timesheetCalculationMethod,
                        paymentScheduleType: (selectedContract as any).paymentScheduleType,
                        paymentDay: (selectedContract as any).paymentDay,
                        paymentDaysAfterPeriod: (selectedContract as any).paymentDaysAfterPeriod,
                      },
                      6,
                    );
                  } catch {
                    schedule = [];
                  }
                  if (schedule.length === 0) return null;
                  return (
                    <div className="border rounded-lg overflow-hidden">
                      <div className="px-4 py-2 bg-secondary-50 border-b flex items-center justify-between">
                        <p className="text-xs font-semibold uppercase tracking-wide text-secondary-700">Timesheet Periods &amp; Pay Dates</p>
                        <Badge variant="secondary" className="text-[10px]">Next {schedule.length}</Badge>
                      </div>
                      <table className="w-full text-sm">
                        <thead className="bg-secondary-50 text-xs text-secondary-600">
                          <tr>
                            <th className="px-4 py-2 text-left font-medium">#</th>
                            <th className="px-4 py-2 text-left font-medium">Period Start</th>
                            <th className="px-4 py-2 text-left font-medium">Period End</th>
                            <th className="px-4 py-2 text-left font-medium">Pay Date</th>
                          </tr>
                        </thead>
                        <tbody>
                          {schedule.map((p) => (
                            <tr key={p.number} className="border-t">
                              <td className="px-4 py-2">{p.number}</td>
                              <td className="px-4 py-2">{fmt(p.start)}</td>
                              <td className="px-4 py-2">{fmt(p.end)}</td>
                              <td className="px-4 py-2 font-semibold text-emerald-700">{fmt(p.payDate)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  );
                })()}

                {/* Project rate lines — only when contract uses multiple rates */}
                {selectedContract.rateStructure === 'multiple' && (
                  <div className="border rounded-lg overflow-hidden">
                    <div className="px-4 py-2 bg-secondary-50 border-b flex items-center justify-between">
                      <p className="text-xs font-semibold uppercase tracking-wide text-secondary-700">Project Rate Lines</p>
                      <Badge variant="secondary" className="text-[10px]">Multi-rate</Badge>
                    </div>
                    <ContractRateLinesPanel
                      contractId={selectedContract.id}
                      currency={selectedContract.currency}
                      rateType={selectedContract.rateType}
                      billedRateLabel={getBilledRateLabel(selectedContract, (user as any)?.userType)}
                    />
                  </div>
                )}

                {/* Tier discounts — client-work contracts only, not visible to workers or host clients */}
                {selectedContract.isForClient && (user as any)?.userType !== 'worker' &&
                 (selectedContract as any)?.viewerRole !== 'host_client' && (
                  <div className="border rounded-lg overflow-hidden">
                    <div className="px-4 py-2 bg-secondary-50 border-b flex items-center justify-between">
                      <p className="text-xs font-semibold uppercase tracking-wide text-secondary-700">Tier Discounts</p>
                      <Badge variant="secondary" className="text-[10px]">Client billing</Badge>
                    </div>
                    <ContractTierDiscountsPanel
                      contractId={selectedContract.id}
                      startDate={selectedContract.startDate}
                    />
                  </div>
                )}

                {/* Client / Project info — only when isForClient. Prefer the linked host-client
                    business record's fields (customerBusiness.*); fall back to legacy contract fields. */}
                {selectedContract.isForClient && (
                  (selectedContract as any).clientName ||
                  (selectedContract as any).clientAddress ||
                  (selectedContract as any).customerBusinessName ||
                  (selectedContract as any).customerBusiness?.name ||
                  (selectedContract as any).customerBusiness?.address
                ) && (
                  <div className="border rounded-lg overflow-hidden">
                    <div className="px-4 py-2 bg-secondary-50 border-b">
                      <p className="text-xs font-semibold uppercase tracking-wide text-secondary-700">Client / Project</p>
                    </div>
                    <div className="grid grid-cols-2 gap-4 p-4 text-sm">
                      {((selectedContract as any).customerBusiness?.name || (selectedContract as any).customerBusinessName) && (
                        <div><span className="text-xs text-muted-foreground">Host Client: </span><span className="font-medium">{(selectedContract as any).customerBusiness?.name || (selectedContract as any).customerBusinessName}</span></div>
                      )}
                      {(selectedContract as any).clientName && (
                        <div><span className="text-xs text-muted-foreground">Client Name: </span><span className="font-medium">{(selectedContract as any).clientName}</span></div>
                      )}
                      {(selectedContract as any).clientCountry && (
                        <div><span className="text-xs text-muted-foreground">Country: </span><span className="font-medium">{(selectedContract as any).clientCountry}</span></div>
                      )}
                      {(selectedContract as any).clientCity && (
                        <div><span className="text-xs text-muted-foreground">City: </span><span className="font-medium">{(selectedContract as any).clientCity}</span></div>
                      )}
                      {((selectedContract as any).customerBusiness?.contactEmail || (selectedContract as any).clientContactEmail) && (
                        <div><span className="text-xs text-muted-foreground">Contact Email: </span><span className="font-medium">{(selectedContract as any).customerBusiness?.contactEmail || (selectedContract as any).clientContactEmail}</span></div>
                      )}
                      {(selectedContract as any).clientContactPhone && (
                        <div><span className="text-xs text-muted-foreground">Contact Phone: </span><span className="font-medium">{(selectedContract as any).clientContactPhone}</span></div>
                      )}
                      {((selectedContract as any).customerBusiness?.address || (selectedContract as any).clientAddress) && (
                        <div className="col-span-2"><span className="text-xs text-muted-foreground">Address: </span><span className="font-medium whitespace-pre-wrap">{(selectedContract as any).customerBusiness?.address || (selectedContract as any).clientAddress}</span></div>
                      )}
                    </div>
                  </div>
                )}

                {/* Host client confirmation — Customer Work only; SDP and the employing business update it */}
                {selectedContract.isForClient && (user as any)?.userType !== 'worker' && (
                  <HostClientConfirmationPanel
                    contract={selectedContract}
                    canUpdate={canUseContractActions(user as any, selectedContract)}
                    showNote={(selectedContract as any)?.viewerRole !== 'host_client'}
                    onUpdate={() => openQuickAction(selectedContract, 'confirm')}
                  />
                )}

                {/* SDP / Third-party entity references */}
                {((selectedContract as any).sdpEntityId || (selectedContract as any).thirdPartyBusinessId || (selectedContract as any).thirdPartyBusinessName) && (
                  <div className="border rounded-lg overflow-hidden">
                    <div className="px-4 py-2 bg-secondary-50 border-b">
                      <p className="text-xs font-semibold uppercase tracking-wide text-secondary-700">Entity References</p>
                    </div>
                    <div className="grid grid-cols-2 gap-4 p-4 text-sm">
                      {(selectedContract as any).sdpEntityId && (
                        <div><span className="text-xs text-muted-foreground">SDP Entity: </span><span className="font-medium">{(selectedContract as any).sdpEntityId}</span></div>
                      )}
                      {(selectedContract as any).thirdPartyBusinessName && (
                        <div><span className="text-xs text-muted-foreground">Third Party Vendor: </span><span className="font-medium">{(selectedContract as any).thirdPartyBusinessName}</span></div>
                      )}
                    </div>
                  </div>
                )}

                {/* Job Description */}
                {(selectedContract as any).jobDescription && (
                  <div className="border rounded-lg overflow-hidden">
                    <div className="px-4 py-2 bg-secondary-50 border-b">
                      <p className="text-xs font-semibold uppercase tracking-wide text-secondary-700">Job Description</p>
                    </div>
                    <div className="p-4">
                      <p className="text-sm whitespace-pre-wrap text-secondary-800">{(selectedContract as any).jobDescription}</p>
                    </div>
                  </div>
                )}

                {/* Signature Activity */}
                {(selectedContract.signedAt || (selectedContract as any).emailSentAt || (selectedContract as any).emailViewedAt || (selectedContract as any).signatureText) && (
                  <div className="border rounded-lg overflow-hidden">
                    <div className="px-4 py-2 bg-secondary-50 border-b">
                      <p className="text-xs font-semibold uppercase tracking-wide text-secondary-700">{getSigningVocabulary((selectedContract as any).signingMode).activityTitle}</p>
                    </div>
                    <div className="grid grid-cols-2 gap-4 p-4 text-sm">
                      {(selectedContract as any).emailSentAt && (
                        <div><span className="text-xs text-muted-foreground">Email Sent: </span><span className="font-medium">{new Date((selectedContract as any).emailSentAt).toLocaleString()}</span></div>
                      )}
                      {(selectedContract as any).emailViewedAt && (
                        <div><span className="text-xs text-muted-foreground">Email Viewed: </span><span className="font-medium">{new Date((selectedContract as any).emailViewedAt).toLocaleString()}</span></div>
                      )}
                      {selectedContract.signedAt && (
                        <div><span className="text-xs text-muted-foreground">{getSigningVocabulary((selectedContract as any).signingMode).doneLabel}: </span><span className="font-medium">{new Date(selectedContract.signedAt).toLocaleString()}</span></div>
                      )}
                      {(selectedContract as any).signatureText && (
                        <div><span className="text-xs text-muted-foreground">{(selectedContract as any).signedVia === SIGNED_ON_BEHALF ? "Acknowledged By" : getSigningVocabulary((selectedContract as any).signingMode).doneByLabel}: </span><span className="font-medium">{(selectedContract as any).signatureText}</span></div>
                      )}
                      {(selectedContract as any).signedVia === SIGNED_ON_BEHALF && (
                        <>
                          <div data-testid="text-acknowledgment-recorded-by"><span className="text-xs text-muted-foreground">Recorded on behalf by: </span><span className="font-medium">{(selectedContract as any).signedOnBehalfByName || "SDP Global Pay"}</span></div>
                          {(selectedContract as any).signedOnBehalfDate && (
                            <div><span className="text-xs text-muted-foreground">Acknowledged outside the platform on: </span><span className="font-medium">{formatSummaryDate((selectedContract as any).signedOnBehalfDate)}</span></div>
                          )}
                          {/* The server leaves the note out for workers and host clients. */}
                          {(selectedContract as any).signedOnBehalfNote && (
                            <div className="col-span-2" data-testid="text-acknowledgment-note"><span className="text-xs text-muted-foreground">How it was confirmed: </span><span className="font-medium whitespace-pre-wrap">{(selectedContract as any).signedOnBehalfNote}</span></div>
                          )}
                        </>
                      )}
                    </div>
                  </div>
                )}

              </div>

              {/* Remuneration Lines — Gating for business users viewing pending salary contracts */}
              {(user as any)?.userType === 'business_user' && selectedContract.rateType === 'annual' && selectedContract.status === 'pending_sdp_review' && (
                <div className="flex items-start gap-3 p-4 bg-amber-50 border border-amber-200 rounded-lg">
                  <Info className="h-4 w-4 text-amber-600 mt-0.5 flex-shrink-0" />
                  <p className="text-sm text-amber-800">
                    Pay breakdown pending SDP confirmation. You will be notified once the breakdown has been reviewed and the contract is ready to issue.
                  </p>
                </div>
              )}

              {/* SDP Remuneration Lines Panel — SDP internal only */}
              {((user as any)?.userType === 'sdp_internal' || (user as any)?.userType === 'sdp_super_admin') && (
                <SdpRemunerationPanel contract={selectedContract} />
              )}

              {/* SDP Billing Lines Panel — SDP internal only */}
              {((user as any)?.userType === 'sdp_internal' || (user as any)?.userType === 'sdp_super_admin') && (
                <SdpBillingLinesPanel contractId={selectedContract.id} isForClient={!!selectedContract.isForClient} />
              )}

              {/* Australian Modern Award / EBA & Negotiated Rate Compliance Checker */}
              {(user as any)?.featureFlags?.auAwardsEnabled === true &&
                (user as any)?.userType !== 'worker' &&
                (selectedContract as any)?.viewerRole !== 'host_client' &&
                String(selectedContract.countryId || '').toLowerCase() === 'au' && (
                  <NegotiatedRateCheckerPanel
                    contractId={selectedContract.id}
                    isSdpAdmin={
                      (user as any)?.sdpRole === 'sdp_super_admin' ||
                      (user as any)?.sdpRole === 'sdp_admin'
                    }
                  />
                )}

              {/* SDP Billing Terms acceptance — SDP and the employing business */}
              {(user as any)?.userType !== 'worker' && (selectedContract as any)?.viewerRole !== 'host_client' && (
                <ContractBillingTermsPanel
                  contractId={selectedContract.id}
                  billingMode={(selectedContract as any).billingMode}
                  isForClient={selectedContract.isForClient}
                  businessId={selectedContract.businessId}
                  businessName={(selectedContract as any).business?.name}
                  countryId={(selectedContract as any).countryId ?? undefined}
                  canAccept={(user as any)?.userType === 'sdp_internal' || ((user as any)?.userType === 'business_user' && (user as any)?.business?.id === selectedContract.businessId)}
                  acceptMode={(user as any)?.userType === 'sdp_internal' ? 'sdp_offline' : 'in_app'}
                />
              )}

              {/* Contract Change History — SDP internal only */}
              {((user as any)?.userType === 'sdp_internal' || (user as any)?.userType === 'sdp_super_admin') && (
                <ContractChangeHistoryPanel contractId={selectedContract.id} />
              )}

              {/* Actions - Different for workers vs business users */}
              <div className="flex flex-wrap justify-center gap-2 pt-4 border-t mt-2">
                {((user as any)?.userType === 'worker' || (selectedContract as any)?.readOnly === true) ? (
                  // Worker / Host Client view - read-only
                  <>
                    {(selectedContract as any)?.viewerRole === 'host_client' && (
                      <div className="flex items-center gap-2 px-3 py-2 bg-blue-50 text-blue-700 rounded-md">
                        <Lock className="h-4 w-4" />
                        <span className="text-sm font-medium">Host Client View (Read-only)</span>
                      </div>
                    )}
                    {(selectedContract as any)?.signingMode !== 'acknowledgment' && (
                    <Button
                      variant="outline"
                      size="sm"
                      data-testid="button-view-document"
                      onClick={() => {
                        if (!selectedContract?.contractDocument) {
                          toast({
                            title: "No Document",
                            description: "This contract document has not been generated yet.",
                            variant: "destructive"
                          });
                          return;
                        }
                        setShowContractDocument(true);
                      }}
                    >
                      <FileText className="mr-2 h-4 w-4" />
                      View Document
                    </Button>
                    )}
                    {selectedContract?.signedAt && (
                      <div className="flex items-center gap-2 px-3 py-1.5 bg-green-50 text-green-700 rounded-md text-sm">
                        <CheckCircle className="h-4 w-4" />
                        <span className="font-medium">{getSigningVocabulary((selectedContract as any).signingMode).doneLabel}</span>
                      </div>
                    )}
                  </>
                ) : (
                  // Business/SDP Internal view - full functionality with locking
                  (() => {
                    const sigStatus = selectedContract?.derivedSignatureStatus || selectedContract?.signatureStatus || '';
                    const isLocked = ['sent_for_signature', 'partially_signed'].includes(sigStatus);
                    const isFullySigned = sigStatus === 'fully_signed' || !!selectedContract?.signedAt;
                    // Signed outside the platform: no document, acknowledgment wording.
                    const vocab = getSigningVocabulary((selectedContract as any)?.signingMode);
                    const isAck = vocab.isAcknowledgment;
                    return (
                      <>
                        {/* Delete sits apart at the left edge (mr-auto); the other actions form
                            one right-aligned group that wraps as a block, never one stray button.
                            Every signing state; the server refuses once timesheets / invoices exist. */}
                        {canUseContractActions(user as any, selectedContract) && (
                          <Button
                            variant="outline"
                            size="sm"
                            className="mr-auto border-destructive/40 text-destructive hover:bg-destructive/10 hover:text-destructive"
                            onClick={() => setDeleteTarget(selectedContract)}
                            title="Delete this contract"
                            data-testid="button-delete-contract"
                          >
                            <Trash2 className="mr-2 h-4 w-4" />
                            Delete
                          </Button>
                        )}
                        <div className="flex flex-wrap items-center justify-end gap-2">
                        {/* Edit or Recall based on lock state */}
                        {isFullySigned ? (
                          <>
                            <div className="flex items-center gap-2 px-3 py-1.5 bg-green-50 text-green-700 rounded-md text-sm" data-testid="badge-signed-locked">
                              <Lock className="h-4 w-4" />
                              <span className="font-medium">{vocab.lockedLabel}</span>
                            </div>
                            {/* Renegotiation is an SDP-only action. Business users can request it but cannot trigger themselves. */}
                            {(user as any)?.userType === 'sdp_internal' && (
                              <Button
                                variant="outline"
                                size="sm"
                                className="border-orange-400 text-orange-700 hover:bg-orange-50"
                                data-testid="button-renegotiate-contract"
                                onClick={() => {
                                  setContractToRenegotiate(selectedContract);
                                  setShowRenegotiateDialog(true);
                                }}
                              >
                                <RotateCcw className="mr-2 h-4 w-4" />
                                Renegotiate
                              </Button>
                            )}
                          </>
                        ) : isLocked ? (
                          <Button
                            variant="outline"
                            size="sm"
                            className="border-amber-400 text-amber-700 hover:bg-amber-50"
                            data-testid="button-recall-contract"
                            onClick={() => {
                              setContractToRecall(selectedContract);
                              setShowRecallDialog(true);
                            }}
                          >
                            <RotateCcw className="mr-2 h-4 w-4" />
                            Recall
                          </Button>
                        ) : (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => {
                              setIsEditingContract(true);
                              setShowContractDetails(false);
                              setShowContractWizard(true);
                            }}
                            data-testid="button-edit-contract"
                          >
                            <Edit className="mr-2 h-4 w-4" />
                            Edit Contract
                          </Button>
                        )}
                        {!isAck && (
                        <Button
                          variant="outline"
                          size="sm"
                          data-testid="button-view-document"
                          onClick={() => {
                            if (!selectedContract?.contractDocument) {
                              toast({
                                title: "No Document",
                                description: "This contract document has not been generated yet.",
                                variant: "destructive"
                              });
                              return;
                            }
                            setShowContractDocument(true);
                          }}
                        >
                          <FileText className="mr-2 h-4 w-4" />
                          View Document
                        </Button>
                        )}
                        {!isLocked && !isFullySigned && !isAck && (selectedContract as any).templateId && (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => refreshDocumentMutation.mutate(selectedContract.id)}
                            disabled={refreshDocumentMutation.isPending}
                            data-testid="button-refresh-document"
                            title="Re-render the saved document with the latest remuneration lines, role title, etc."
                          >
                            {refreshDocumentMutation.isPending ? (
                              <>
                                <Clock className="mr-2 h-4 w-4 animate-spin" />
                                Refreshing...
                              </>
                            ) : (
                              <>
                                <RotateCcw className="mr-2 h-4 w-4" />
                                Refresh Document
                              </>
                            )}
                          </Button>
                        )}
                        {canRecordAcknowledgment(user as any, selectedContract as any) && (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => setAcknowledgeTarget(selectedContract)}
                            title="Record the acknowledgment on behalf of the worker"
                            data-testid="button-record-acknowledgment"
                          >
                            <CheckCircle className="mr-2 h-4 w-4" />
                            Record Acknowledgment
                          </Button>
                        )}
                        {!isLocked && !isFullySigned && (
                          <Button
                            variant="default"
                            size="sm"
                            onClick={() => sendForSigningMutation.mutate(selectedContract)}
                            disabled={sendForSigningMutation.isPending}
                            data-testid="button-send-for-signing"
                          >
                            {sendForSigningMutation.isPending ? (
                              <>
                                <Clock className="mr-2 h-4 w-4 animate-spin" />
                                Sending...
                              </>
                            ) : (
                              <>
                                <Mail className="mr-2 h-4 w-4" />
                                {vocab.sendAction}
                              </>
                            )}
                          </Button>
                        )}
                        {isLocked && (
                          <div className="flex items-center gap-2 px-3 py-1.5 bg-amber-50 text-amber-700 rounded-md text-sm">
                            <Clock className="h-4 w-4" />
                            {vocab.awaitingLabel}
                          </div>
                        )}
                        {(isLocked || isFullySigned) && (
                          <Button variant="outline" size="sm" onClick={() => setShowContractDetails(false)} data-testid="button-close-contract">
                            Close
                          </Button>
                        )}
                        </div>
                      </>
                    );
                  })()
                )}
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Contract Document Viewer Modal */}
      <Dialog open={showContractDocument} onOpenChange={setShowContractDocument}>
        <DialogContent className="max-w-4xl max-h-[80vh]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <FileText className="h-5 w-5" />
              Contract Document - {selectedContract?.contractName || selectedContract?.customRoleTitle || selectedContract?.roleTitle?.title || 'Contract'}
            </DialogTitle>
          </DialogHeader>
          
          {selectedContract?.contractDocument ? (
            <div className="space-y-4">
              {/* Contract metadata */}
              <div className="grid grid-cols-2 gap-4 p-3 bg-secondary-50 rounded-lg text-sm">
                <div>
                  <span className="text-muted-foreground">Worker: </span>
                  <span className="font-medium">
                    {selectedContract.worker?.firstName} {selectedContract.worker?.lastName}
                  </span>
                </div>
                <div>
                  <span className="text-muted-foreground">Business: </span>
                  <span className="font-medium">{selectedContract.business?.name}</span>
                </div>
              </div>

              {/* Contract document content */}
              <div className="border rounded-lg p-6 bg-white max-h-[50vh] overflow-y-auto">
                <div className="whitespace-pre-wrap text-sm leading-relaxed" data-testid="contract-document-content">
                  {selectedContract.contractDocument}
                </div>
              </div>

              {/* Action buttons */}
              <div className="flex justify-end gap-3 pt-2">
                <Button 
                  variant="outline" 
                  onClick={() => {
                    const printWindow = window.open('', '_blank');
                    if (printWindow) {
                      printWindow.document.write(`
                        <html>
                          <head>
                            <title>Contract - ${selectedContract.contractName || selectedContract.customRoleTitle || selectedContract.roleTitle?.title || 'Contract'}</title>
                            <style>
                              body { font-family: Arial, sans-serif; padding: 40px; line-height: 1.6; }
                              h1 { color: #333; }
                              .metadata { background: #f5f5f5; padding: 15px; margin-bottom: 20px; border-radius: 5px; }
                              .content { white-space: pre-wrap; }
                            </style>
                          </head>
                          <body>
                            <h1>${selectedContract.contractName || selectedContract.customRoleTitle || selectedContract.roleTitle?.title || 'Contract'}</h1>
                            <div class="metadata">
                              <p><strong>Worker:</strong> ${selectedContract.worker?.firstName} ${selectedContract.worker?.lastName}</p>
                              <p><strong>Business:</strong> ${selectedContract.business?.name}</p>
                              <p><strong>Date:</strong> ${new Date().toLocaleDateString()}</p>
                            </div>
                            <div class="content">${selectedContract.contractDocument}</div>
                          </body>
                        </html>
                      `);
                      printWindow.document.close();
                      printWindow.print();
                    }
                  }}
                  data-testid="button-print-document"
                >
                  <ExternalLink className="mr-2 h-4 w-4" />
                  Print / Download
                </Button>
                <Button variant="outline" onClick={() => setShowContractDocument(false)} data-testid="button-close-document">
                  Close
                </Button>
              </div>
            </div>
          ) : (
            <div className="text-center py-8 text-muted-foreground">
              <FileText className="mx-auto h-12 w-12 mb-3" />
              <p>No contract document available</p>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Recall Confirmation Dialog */}
      <Dialog open={showRecallDialog} onOpenChange={setShowRecallDialog}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <RotateCcw className="h-5 w-5 text-amber-600" />
              Recall Contract
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <p className="text-sm text-secondary-600">
              Recalling this contract will cancel the {getSigningVocabulary(contractToRecall?.signingMode).nounAction} request. The worker will need to {getSigningVocabulary(contractToRecall?.signingMode).verbPresent} again after edits are made.
            </p>
            <p className="text-sm font-medium text-secondary-800">
              Contract: {contractToRecall?.contractName || contractToRecall?.customRoleTitle || contractToRecall?.roleTitle?.title || 'Contract'} — {contractToRecall?.worker?.firstName} {contractToRecall?.worker?.lastName}
            </p>
            <div className="flex justify-end gap-3">
              <Button variant="outline" onClick={() => { setShowRecallDialog(false); setContractToRecall(null); }}>
                Cancel
              </Button>
              <Button
                className="bg-amber-600 hover:bg-amber-700 text-white"
                disabled={recallContractMutation.isPending}
                onClick={() => contractToRecall && recallContractMutation.mutate(contractToRecall.id)}
                data-testid="button-confirm-recall"
              >
                {recallContractMutation.isPending ? 'Recalling...' : 'Yes, Recall Contract'}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Renegotiate Confirmation Dialog */}
      <Dialog open={showRenegotiateDialog} onOpenChange={setShowRenegotiateDialog}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <RotateCcw className="h-5 w-5 text-orange-600" />
              Renegotiate Contract
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <p className="text-sm text-secondary-600">
              This will unlock the {getSigningVocabulary(contractToRenegotiate?.signingMode).verbPast} contract for editing. The previous record is preserved as audit history, but the worker will need to {getSigningVocabulary(contractToRenegotiate?.signingMode).verbPresent} the revised contract once you re-send it.
            </p>
            <p className="text-sm font-medium text-secondary-800">
              Contract: {contractToRenegotiate?.contractName || contractToRenegotiate?.customRoleTitle || contractToRenegotiate?.roleTitle?.title || 'Contract'} — {contractToRenegotiate?.worker?.firstName} {contractToRenegotiate?.worker?.lastName}
            </p>
            <div className="flex justify-end gap-3">
              <Button variant="outline" onClick={() => { setShowRenegotiateDialog(false); setContractToRenegotiate(null); }}>
                Cancel
              </Button>
              <Button
                className="bg-orange-600 hover:bg-orange-700 text-white"
                disabled={renegotiateContractMutation.isPending}
                onClick={() => contractToRenegotiate && renegotiateContractMutation.mutate(contractToRenegotiate.id)}
                data-testid="button-confirm-renegotiate"
              >
                {renegotiateContractMutation.isPending ? 'Reopening...' : 'Yes, Reopen for Editing'}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}