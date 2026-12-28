/**
 * "Request to engage workers through your business": the business becomes the
 * employer of record in a country, after SDP approves. One request (entity) per
 * country, each with its own status.
 *
 *   <EmployingEntityRequest />                                 business user, own business (profile tab)
 *   <EmployingEntityRequest businessId="…" focusEntityId="…" /> SDP (Businesses page, Employing Entities review dialog)
 *
 * Registration country: the identity comes from the business profile (snapshot on
 * submit). Any other country (subsidiary / branch): the identity is typed in.
 * Every request adds bank details and supporting documents (at least one). SDP
 * super admin / admin get the review actions.
 * Rules: shared/employerEntity.ts; endpoints: /api/business-entity*.
 */

import { useEffect, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { AlertTriangle, CheckCircle2, ChevronDown, Clock, FileText, Info, MessageSquareWarning, Plus, X, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ObjectUploader } from "@/components/shared/ObjectUploader";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import {
  BUSINESS_ENTITY_STATUS_LABEL,
  ENTITY_DOCUMENT_ACCEPT,
  ENTITY_DOCUMENT_HELP,
  ENTITY_DOCUMENT_KIND_LABEL,
  ENTITY_DOCUMENT_KINDS,
  ENTITY_DOCUMENT_MAX_BYTES,
  ENTITY_DOCUMENTS_MAX,
  ENTITY_DOCUMENTS_MIN,
  ENTITY_REQUEST_TITLE,
  canReviewEntityRequest,
  canSubmitEntityRequest,
  type BusinessEntityStatus,
  type EntityDocument,
  type EntityDocumentKind,
  type EntityHistoryEntry,
} from "@shared/employerEntity";
import { extractApiErrorMessage } from "@/lib/apiError";

export type EntityView = {
  id: string;
  businessId: string;
  businessName: string | null;
  countryId: string;
  countryName: string | null;
  legalName: string;
  registrationNumber: string | null;
  taxIdentificationNumber: string | null;
  address: string | null;
  bankName: string | null;
  bankAccountNumber: string | null;
  swiftBicCode: string | null;
  iban: string | null;
  documents: EntityDocument[];
  status: BusinessEntityStatus;
  submittedAt: string | null;
  reviewedAt: string | null;
  reviewNote: string | null;
  contractCount: number;
  history: EntityHistoryEntry[];
};

export type EntityRequestData = {
  business: { id: string; name: string };
  profile: {
    legalName: string;
    countryId: string | null;
    countryName: string | null;
    registrationNumber: string | null;
    taxIdentificationNumber: string | null;
    address: string | null;
    countryActive: boolean;
  };
  profileMissing: string[];
  profileMissingText: string | null;
  entities: EntityView[];
  /** Countries a request can be sent (or resubmitted) for; the registration country first. */
  availableCountries: Array<{ id: string; name: string; isHome: boolean; hasRequest: boolean }>;
  canReview: boolean;
};

export function entityRequestQueryKey(businessId?: string) {
  return ["/api/business-entity", businessId ?? "me"] as const;
}

export function useEntityRequest(businessId?: string, enabled = true) {
  return useQuery<EntityRequestData>({
    queryKey: entityRequestQueryKey(businessId),
    queryFn: async () => {
      const qs = businessId ? `?businessId=${encodeURIComponent(businessId)}` : "";
      return (await apiRequest("GET", `/api/business-entity${qs}`)).json();
    },
    enabled,
    retry: false,
  });
}

/** Every key that shows this data: the request, the wizard / payslip / sidebar gate, the SDP page. */
export function invalidateEntityQueries() {
  return queryClient.invalidateQueries({
    predicate: (q) => {
      const k = q.queryKey[0];
      return typeof k === "string" && (k.startsWith("/api/business-entit") || k.startsWith("/api/admin/employing-entities"));
    },
  });
}

const STATUS_CLASS: Record<BusinessEntityStatus, string> = {
  pending: "bg-amber-50 text-amber-800 border-amber-200",
  more_info_requested: "bg-orange-50 text-orange-800 border-orange-200",
  approved: "bg-emerald-50 text-emerald-800 border-emerald-200",
  rejected: "bg-red-50 text-red-800 border-red-200",
  revoked: "bg-secondary-100 text-secondary-700 border-secondary-200",
};

export function EntityStatusBadge({ status }: { status: BusinessEntityStatus | null | undefined }) {
  if (!status) return <Badge variant="outline">Not requested</Badge>;
  return <Badge variant="outline" className={STATUS_CLASS[status]} data-testid={`badge-entity-status-${status}`}>{BUSINESS_ENTITY_STATUS_LABEL[status]}</Badge>;
}

const HISTORY_LABEL: Record<string, string> = {
  submitted: "Submitted",
  resubmitted: "Resubmitted",
  approved: "Approved",
  rejected: "Rejected",
  more_info_requested: "More information requested",
  revoked: "Revoked",
  bank_details_updated: "Bank details corrected by SDP",
};

function fmt(d: string | null | undefined) {
  return d ? new Date(d).toLocaleString() : "";
}

type Bank = { bankName: string; bankAccountNumber: string; swiftBicCode: string; iban: string };
const emptyBank: Bank = { bankName: "", bankAccountNumber: "", swiftBicCode: "", iban: "" };
const bankFrom = (e: EntityView | null | undefined): Bank => ({
  bankName: e?.bankName ?? "",
  bankAccountNumber: e?.bankAccountNumber ?? "",
  swiftBicCode: e?.swiftBicCode ?? "",
  iban: e?.iban ?? "",
});

/** A document in the form: `saved` = already on the request (can be opened). */
type DocDraft = { path: string; name: string; kind: EntityDocumentKind; saved: boolean };
const docsFrom = (e: EntityView | null | undefined): DocDraft[] =>
  (e?.documents ?? []).map((d) => ({ path: d.path, name: d.name, kind: d.kind, saved: true }));

function documentKindSelect(value: EntityDocumentKind, onChange: (k: EntityDocumentKind) => void, className: string, testId: string) {
  return (
    <Select value={value} onValueChange={(v) => onChange(v as EntityDocumentKind)}>
      <SelectTrigger className={className} data-testid={testId}><SelectValue /></SelectTrigger>
      <SelectContent>
        {ENTITY_DOCUMENT_KINDS.map((k) => <SelectItem key={k} value={k}>{ENTITY_DOCUMENT_KIND_LABEL[k]}</SelectItem>)}
      </SelectContent>
    </Select>
  );
}

function bankFields(bank: Bank, setBank: (b: Bank) => void, disabled: boolean) {
  const field = (k: keyof Bank, label: string) => (
    <div className="space-y-1">
      <Label htmlFor={`entity-${k}`}>{label}</Label>
      <Input id={`entity-${k}`} value={bank[k]} disabled={disabled} onChange={(e) => setBank({ ...bank, [k]: e.target.value })} data-testid={`input-entity-${k}`} />
    </div>
  );
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {field("bankName", "Bank name")}
      {field("bankAccountNumber", "Account number")}
      {field("swiftBicCode", "SWIFT / BIC")}
      {field("iban", "IBAN")}
    </div>
  );
}

function summaryRow(label: string, value: string | null | undefined) {
  return (
    <div className="grid grid-cols-3 gap-2 py-1 text-sm">
      <span className="text-muted-foreground">{label}</span>
      <span className="col-span-2 font-medium break-words">{value || <span className="text-muted-foreground font-normal">Not on file</span>}</span>
    </div>
  );
}

export function EntityHistoryList({ history }: { history: EntityHistoryEntry[] }) {
  if (!history?.length) return null;
  return (
    <ol className="space-y-2 text-sm" data-testid="list-entity-history">
      {[...history].reverse().map((h, i) => (
        <li key={i} className="border-l-2 border-secondary-200 pl-3">
          <div className="font-medium">{HISTORY_LABEL[h.action] ?? h.action}</div>
          <div className="text-xs text-muted-foreground">{fmt(h.at)}{h.byName ? ` · ${h.byName}` : ""}</div>
          {h.note && <div className="mt-1 whitespace-pre-wrap text-secondary-700">{h.note}</div>}
        </li>
      ))}
    </ol>
  );
}

/** SDP review actions (approve / reject / request info / revoke / correct bank details). */
export function EntityReviewActions({ entity }: { entity: EntityView }) {
  const { toast } = useToast();
  const [dialog, setDialog] = useState<null | "reject" | "request_info" | "revoke" | "bank">(null);
  const [note, setNote] = useState("");
  const [bank, setBank] = useState<Bank>(bankFrom(entity));

  const mutation = useMutation({
    mutationFn: async (args: { kind: "approve" | "reject" | "request_info" | "revoke" | "bank" }) => {
      if (args.kind === "revoke") return (await apiRequest("POST", `/api/business-entity/${entity.id}/revoke`, { note })).json();
      if (args.kind === "bank") return (await apiRequest("PATCH", `/api/business-entity/${entity.id}`, bank)).json();
      return (await apiRequest("POST", `/api/business-entity/${entity.id}/review`, { action: args.kind, note })).json();
    },
    onSuccess: (_d, args) => {
      const done: Record<string, string> = {
        approve: "Request approved", reject: "Request rejected", request_info: "More information requested",
        revoke: "Entity revoked", bank: "Bank details saved",
      };
      toast({ title: done[args.kind] });
      setDialog(null);
      setNote("");
      invalidateEntityQueries();
    },
    onError: (err) => toast({ title: "Could not save", description: extractApiErrorMessage(err, "Please try again."), variant: "destructive" }),
  });

  const reviewable = canReviewEntityRequest(entity.status);
  const noteRequired = dialog === "reject" || dialog === "request_info" || dialog === "revoke";
  const dialogTitle = dialog === "reject" ? "Reject the request" : dialog === "request_info" ? "Ask for more information"
    : dialog === "revoke" ? "Revoke this business as employer" : "Correct bank details";

  return (
    <div className="flex flex-wrap gap-2" data-testid="entity-review-actions">
      {reviewable && (
        <>
          <Button type="button" size="sm" onClick={() => mutation.mutate({ kind: "approve" })} disabled={mutation.isPending} data-testid="button-entity-approve">
            Approve
          </Button>
          <Button type="button" size="sm" variant="outline" onClick={() => setDialog("request_info")} data-testid="button-entity-request-info">
            Request more info
          </Button>
          <Button type="button" size="sm" variant="outline" className="text-red-600" onClick={() => setDialog("reject")} data-testid="button-entity-reject">
            Reject
          </Button>
        </>
      )}
      {entity.status === "approved" && (
        <>
          <Button type="button" size="sm" variant="outline" onClick={() => { setBank(bankFrom(entity)); setDialog("bank"); }} data-testid="button-entity-edit-bank">
            Correct bank details
          </Button>
          <Button type="button" size="sm" variant="outline" className="text-red-600" onClick={() => setDialog("revoke")} data-testid="button-entity-revoke">
            Revoke
          </Button>
        </>
      )}

      <Dialog open={!!dialog} onOpenChange={(o) => { if (!o) { setDialog(null); setNote(""); } }}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{dialogTitle}</DialogTitle>
            <DialogDescription>
              {dialog === "revoke"
                ? "New contracts in this country will use SDP as the employer. Refused while the business employs workers on live contracts."
                : dialog === "bank" ? "These details print on contracts where the business is the employer."
                : "The business receives this message by email and on its request."}
            </DialogDescription>
          </DialogHeader>
          {dialog === "bank" ? bankFields(bank, setBank, false) : (
            <Textarea value={note} onChange={(e) => setNote(e.target.value)} rows={4} placeholder="Message to the business" data-testid="textarea-entity-review-note" />
          )}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setDialog(null)}>Cancel</Button>
            <Button
              type="button"
              onClick={() => dialog && mutation.mutate({ kind: dialog })}
              disabled={mutation.isPending || (noteRequired && !note.trim())}
              className={dialog === "reject" || dialog === "revoke" ? "bg-red-600 hover:bg-red-700" : undefined}
              data-testid="button-entity-review-confirm"
            >
              {mutation.isPending ? "Saving…" : dialog === "bank" ? "Save" : dialogTitle}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function StatusBanner({ entity }: { entity: EntityView | null }) {
  if (!entity) return null;
  const tone: Record<BusinessEntityStatus, { icon: any; cls: string; text: string }> = {
    pending: { icon: Clock, cls: "border-amber-200 bg-amber-50 text-amber-900", text: `Submitted ${fmt(entity.submittedAt)}. SDP Global Pay is reviewing this request.` },
    more_info_requested: { icon: MessageSquareWarning, cls: "border-orange-200 bg-orange-50 text-orange-900", text: "SDP Global Pay needs more information. Update the details below and resubmit." },
    approved: { icon: CheckCircle2, cls: "border-emerald-200 bg-emerald-50 text-emerald-900", text: `Approved. For work in ${entity.countryName ?? "this country"} you can choose this entity as the employer when creating a contract.` },
    rejected: { icon: XCircle, cls: "border-red-200 bg-red-50 text-red-900", text: "This request was not approved. You can submit a new request." },
    revoked: { icon: AlertTriangle, cls: "border-secondary-200 bg-secondary-50 text-secondary-800", text: "Engaging workers through this entity has been turned off. Existing contracts are unchanged." },
  };
  const t = tone[entity.status];
  const Icon = t.icon;
  return (
    <div className={`flex gap-3 rounded-md border p-3 text-sm ${t.cls}`} data-testid="banner-entity-status">
      <Icon className="mt-0.5 h-4 w-4 shrink-0" />
      <div className="space-y-1">
        <div>{t.text}</div>
        {entity.reviewNote && (entity.status !== "pending") && (
          <div className="whitespace-pre-wrap"><span className="font-semibold">Message from SDP: </span>{entity.reviewNote}</div>
        )}
      </div>
    </div>
  );
}

type Identity = { legalName: string; registrationNumber: string; taxIdentificationNumber: string; address: string };
const identityFrom = (e: EntityView | null | undefined): Identity => ({
  legalName: e?.legalName ?? "",
  registrationNumber: e?.registrationNumber ?? "",
  taxIdentificationNumber: e?.taxIdentificationNumber ?? "",
  address: e?.address ?? "",
});

function identityFields(identity: Identity, setIdentity: (i: Identity) => void) {
  const field = (k: keyof Identity, label: string, multiline = false) => (
    <div className={`space-y-1 ${multiline ? "sm:col-span-2" : ""}`}>
      <Label htmlFor={`entity-identity-${k}`}>{label}</Label>
      {multiline ? (
        <Textarea id={`entity-identity-${k}`} rows={2} value={identity[k]} onChange={(e) => setIdentity({ ...identity, [k]: e.target.value })} data-testid={`input-entity-identity-${k}`} />
      ) : (
        <Input id={`entity-identity-${k}`} value={identity[k]} onChange={(e) => setIdentity({ ...identity, [k]: e.target.value })} data-testid={`input-entity-identity-${k}`} />
      )}
    </div>
  );
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {field("legalName", "Legal name of the entity")}
      {field("registrationNumber", "Registration number")}
      {field("taxIdentificationNumber", "Tax number (optional)")}
      {field("address", "Registered address", true)}
    </div>
  );
}

/**
 * One country's request: the entity's details, bank details, documents, the
 * send button, SDP's review actions and the history. `entity` null = a new
 * request for `countryId`.
 */
export function EntityRequestForm({
  data,
  entity,
  countryId,
  businessId,
  onEditProfile,
  onSent,
}: {
  data: EntityRequestData;
  entity: EntityView | null;
  countryId: string;
  businessId?: string;
  onEditProfile?: () => void;
  onSent?: () => void;
}) {
  const { toast } = useToast();
  const [bank, setBank] = useState<Bank>(emptyBank);
  useEffect(() => { setBank(bankFrom(entity)); }, [entity?.id, entity?.status, entity?.bankName, entity?.bankAccountNumber, entity?.iban, entity?.swiftBicCode]);
  const [identity, setIdentity] = useState<Identity>(identityFrom(entity));
  useEffect(() => { setIdentity(identityFrom(entity)); }, [entity?.id, entity?.status]);
  const [docs, setDocs] = useState<DocDraft[]>([]);
  const savedDocsKey = (entity?.documents ?? []).map((d) => `${d.path}:${d.kind}`).join("|");
  useEffect(() => { setDocs(docsFrom(entity)); }, [entity?.id, entity?.status, savedDocsKey]);
  const [nextKind, setNextKind] = useState<EntityDocumentKind>("registration_certificate");
  const [storingDoc, setStoringDoc] = useState(false);
  const [openingPath, setOpeningPath] = useState<string | null>(null);

  const isSdp = !!businessId;
  const editable = canSubmitEntityRequest(entity?.status);
  const country = data.availableCountries.find((c) => c.id === countryId);
  const isHome = !!countryId && countryId === data.profile.countryId;
  const countryName = entity?.countryName ?? country?.name ?? (isHome ? data.profile.countryName : null) ?? "this country";

  const handleGetUploadParameters = async () => {
    const res = await apiRequest("POST", "/api/objects/upload");
    const body = (await res.json()) as { uploadURL: string };
    return { method: "PUT" as const, url: body.uploadURL };
  };

  const handleUploadComplete = async (result: any) => {
    const uploaded = result?.successful?.[0];
    if (!uploaded?.uploadURL) return;
    setStoringDoc(true);
    try {
      const res = await apiRequest("PUT", "/api/business-entity/documents", { documentURL: uploaded.uploadURL });
      const { objectPath } = (await res.json()) as { objectPath: string };
      setDocs((list) => list.some((d) => d.path === objectPath)
        ? list
        : [...list, { path: objectPath, name: uploaded.name || "Document", kind: nextKind, saved: false }]);
    } catch (err) {
      toast({ title: "Couldn't attach the file", description: extractApiErrorMessage(err, "Please try again."), variant: "destructive" });
    } finally {
      setStoringDoc(false);
    }
  };

  const openDocument = async (path: string) => {
    if (!entity) return;
    setOpeningPath(path);
    try {
      const res = await apiRequest("GET", `/api/business-entity/${entity.id}/document-url?path=${encodeURIComponent(path)}`);
      const { url } = (await res.json()) as { url: string };
      window.open(url, "_blank", "noopener");
    } catch (err) {
      toast({ title: "Couldn't open the file", description: extractApiErrorMessage(err, "Please try again."), variant: "destructive" });
    } finally {
      setOpeningPath(null);
    }
  };

  const submit = useMutation({
    mutationFn: async () => (await apiRequest("PUT", "/api/business-entity", {
      ...bank,
      countryId,
      ...(isHome ? {} : { identity }),
      documents: docs.map(({ path, name, kind }) => ({ path, name, kind })),
      ...(businessId ? { businessId } : {}),
    })).json(),
    onSuccess: () => {
      toast({ title: entity ? "Request resubmitted" : "Request sent", description: "SDP Global Pay will review it and let you know by email." });
      invalidateEntityQueries();
      onSent?.();
    },
    onError: (err) => toast({ title: "Could not send the request", description: extractApiErrorMessage(err, "Please try again."), variant: "destructive" }),
  });

  const profileIncomplete = data.profileMissing.length > 0;
  const shown = editable && isHome ? data.profile : entity ? {
    legalName: entity.legalName,
    countryName: entity.countryName,
    registrationNumber: entity.registrationNumber,
    taxIdentificationNumber: entity.taxIdentificationNumber,
    address: entity.address,
  } : null;
  const bankReady = !!bank.bankName.trim() && (!!bank.bankAccountNumber.trim() || !!bank.iban.trim());
  const identityReady = isHome || (!!identity.legalName.trim() && !!identity.registrationNumber.trim() && !!identity.address.trim());
  /** The business itself, or an SDP super admin / admin acting for it (agents only read). */
  const canEdit = editable && (!isSdp || data.canReview);
  const docsReady = docs.length >= ENTITY_DOCUMENTS_MIN && !storingDoc;
  const countryAvailable = !!country || !!entity;
  const canSend = canEdit && !!countryId && countryAvailable && !profileIncomplete && identityReady && bankReady && docsReady && !submit.isPending;

  return (
    <div className="space-y-4" data-testid={`entity-request-form-${countryId || "new"}`}>
      <StatusBanner entity={entity} />

      <div>
        <div className="mb-1 flex items-center justify-between">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            {editable && isHome ? "From your business details" : editable ? `Your entity in ${countryName}` : "Submitted details"}
          </p>
          {editable && isHome && onEditProfile && (
            <Button type="button" variant="link" size="sm" className="h-auto p-0" onClick={onEditProfile} data-testid="button-entity-edit-profile">
              Edit in Business details
            </Button>
          )}
        </div>
        {editable && !isHome ? (
          canEdit ? (
            <>
              <p className="mb-2 text-sm text-muted-foreground">
                The subsidiary or branch that employs workers in {countryName}, as registered there.
              </p>
              {identityFields(identity, setIdentity)}
            </>
          ) : (
            <div className="rounded-md border px-3 py-2">
              {summaryRow("Legal name", identity.legalName)}
              {summaryRow("Registration number", identity.registrationNumber)}
              {summaryRow("Tax number", identity.taxIdentificationNumber)}
              {summaryRow("Registered address", identity.address)}
            </div>
          )
        ) : shown && (
          <div className="rounded-md border px-3 py-2">
            {summaryRow("Legal name", shown.legalName)}
            {summaryRow("Country", shown.countryName)}
            {summaryRow("Registration number", shown.registrationNumber)}
            {summaryRow("Tax number", shown.taxIdentificationNumber)}
            {summaryRow("Registered address", shown.address)}
          </div>
        )}
        {editable && profileIncomplete && (
          <p className="mt-2 text-sm text-amber-700" data-testid="text-entity-profile-missing">
            Complete the business details first (missing: {data.profileMissingText}).
          </p>
        )}
        {editable && !countryAvailable && (
          <p className="mt-2 text-sm text-amber-700">SDP Global Pay does not operate in this country yet.</p>
        )}
      </div>

      <div>
        <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Bank details for payroll</p>
        {bankFields(bank, setBank, !canEdit)}
        {entity?.status === "approved" && !isSdp && (
          <p className="mt-2 text-xs text-muted-foreground">To change these details, contact SDP Global Pay.</p>
        )}
      </div>

      <div>
        <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Supporting documents</p>
        {canEdit && (
          <p className="mb-2 text-sm text-muted-foreground">
            Attach proof of the entity's registration in {countryName}, for example the certificate of incorporation, the
            employer or payroll registration and a bank letter. {ENTITY_DOCUMENT_HELP}.
          </p>
        )}
        {docs.length === 0 ? (
          <p className="text-sm text-muted-foreground" data-testid="text-entity-no-documents">
            {canEdit ? "No documents attached yet. Attach at least one to send the request." : "No documents were attached."}
          </p>
        ) : (
          <ul className="divide-y rounded-md border" data-testid="list-entity-documents">
            {docs.map((d) => (
              <li key={d.path} className="flex flex-wrap items-center gap-2 px-3 py-2 text-sm">
                <FileText className="h-4 w-4 shrink-0 text-muted-foreground" />
                <span className="min-w-0 flex-1 truncate font-medium" title={d.name}>{d.name}</span>
                {canEdit
                  ? documentKindSelect(d.kind, (k) => setDocs((list) => list.map((x) => (x.path === d.path ? { ...x, kind: k } : x))), "h-8 w-full sm:w-64", "select-entity-document-row-kind")
                  : <span className="text-muted-foreground">{ENTITY_DOCUMENT_KIND_LABEL[d.kind] ?? d.kind}</span>}
                {d.saved ? (
                  <Button type="button" variant="link" size="sm" className="h-auto p-0" onClick={() => openDocument(d.path)} disabled={openingPath === d.path} data-testid="button-entity-document-view">
                    {openingPath === d.path ? "Opening…" : "View"}
                  </Button>
                ) : (
                  <span className="text-xs text-muted-foreground">Not sent yet</span>
                )}
                {canEdit && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7"
                    onClick={() => setDocs((list) => list.filter((x) => x.path !== d.path))}
                    aria-label={`Remove ${d.name}`}
                    data-testid="button-entity-document-remove"
                  >
                    <X className="h-4 w-4" />
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}
        {canEdit && docs.length < ENTITY_DOCUMENTS_MAX && (
          <div className="mt-2 flex flex-wrap items-center gap-2">
            {documentKindSelect(nextKind, setNextKind, "h-10 w-full sm:w-72", "select-entity-document-kind")}
            <ObjectUploader
              maxNumberOfFiles={1}
              maxFileSize={ENTITY_DOCUMENT_MAX_BYTES}
              accept={ENTITY_DOCUMENT_ACCEPT}
              onGetUploadParameters={handleGetUploadParameters}
              onComplete={handleUploadComplete}
              buttonClassName="h-10"
            >
              {storingDoc ? "Attaching…" : "Attach file"}
            </ObjectUploader>
          </div>
        )}
      </div>

      {canEdit && (
        <div className="flex justify-end">
          <Button type="button" onClick={() => submit.mutate()} disabled={!canSend} data-testid="button-entity-submit">
            {submit.isPending ? "Sending…" : !entity ? (isSdp ? "Submit on behalf" : "Send request")
              : entity.status === "rejected" ? "Submit a new request" : "Resubmit"}
          </Button>
        </div>
      )}

      {entity && data.canReview && (
        <div className="border-t pt-3">
          <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">SDP review</p>
          <EntityReviewActions entity={entity} />
        </div>
      )}

      {entity && entity.history?.length > 0 && (
        <div className="border-t pt-3">
          <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">History</p>
          <EntityHistoryList history={entity.history} />
        </div>
      )}
    </div>
  );
}

/** The entity that should open first: the focused one, else one waiting on the business, else the only one. */
function defaultOpenId(entities: EntityView[], focusEntityId?: string): string | null {
  if (focusEntityId && entities.some((e) => e.id === focusEntityId)) return focusEntityId;
  const waiting = entities.find((e) => e.status === "more_info_requested");
  if (waiting) return waiting.id;
  return entities.length === 1 ? entities[0].id : null;
}

export function EmployingEntityRequest({
  businessId,
  onEditProfile,
  focusEntityId,
}: {
  businessId?: string;
  /** Business profile page: switch to the details tab. */
  onEditProfile?: () => void;
  /** Employing Entities page: open this entity's card and scroll to it. */
  focusEntityId?: string;
}) {
  const { data, isLoading, error } = useEntityRequest(businessId);
  const entities = data?.entities ?? [];
  const [openId, setOpenId] = useState<string | null>(null);
  const [initialised, setInitialised] = useState(false);
  const [newCountryId, setNewCountryId] = useState<string | null>(null);

  useEffect(() => {
    if (!data || initialised) return;
    setInitialised(true);
    setOpenId(defaultOpenId(data.entities, focusEntityId));
    // With nothing requested yet, start a request for the registration country.
    if (data.entities.length === 0) {
      const home = data.availableCountries.find((c) => c.isHome) ?? null;
      setNewCountryId(home?.id ?? "");
    }
  }, [data, initialised, focusEntityId]);

  useEffect(() => {
    if (!focusEntityId || openId !== focusEntityId) return;
    requestAnimationFrame(() => {
      document.querySelector(`[data-entity-card="${focusEntityId}"]`)?.scrollIntoView({ block: "start", behavior: "smooth" });
    });
  }, [focusEntityId, openId]);

  if (isLoading) return <p className="text-sm text-muted-foreground">Loading…</p>;
  if (error || !data) return <p className="text-sm text-red-600">{extractApiErrorMessage(error, "Could not load the request.")}</p>;

  const isSdp = !!businessId;
  const canStartNew = !isSdp || data.canReview;
  // A brand-new request can go to any available country that has no request yet.
  const newCountries = data.availableCountries.filter((c) => !c.hasRequest);
  const approvedNames = entities.filter((e) => e.status === "approved").map((e) => e.countryName).filter(Boolean);

  return (
    <div className="space-y-4" data-testid="employing-entity-request">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-semibold text-secondary-900">{ENTITY_REQUEST_TITLE}</h3>
        {canStartNew && newCountryId === null && newCountries.length > 0 && (
          <Button type="button" size="sm" variant="outline" onClick={() => { setNewCountryId(newCountries[0].id); setOpenId(null); }} data-testid="button-entity-request-another">
            <Plus className="mr-1 h-4 w-4" />
            {entities.length ? "Request another country" : "Request a country"}
          </Button>
        )}
      </div>

      <div className="flex gap-2 rounded-md border border-blue-100 bg-blue-50 p-3 text-sm text-blue-900">
        <Info className="mt-0.5 h-4 w-4 shrink-0" />
        <p>
          Once SDP Global Pay approves a country, {isSdp ? `${data.business.name} employs` : "your business employs"} and pays
          the worker itself for work in that country, through the business in its registration country or through its
          subsidiary or branch elsewhere. SDP Global Pay provides the platform and invoices its fees. In every other country
          SDP Global Pay stays the employer.
          {approvedNames.length > 0 && <> Approved: <strong>{approvedNames.join(", ")}</strong>.</>}
        </p>
      </div>

      {entities.map((e) => {
        const open = openId === e.id;
        return (
          <div key={e.id} className="rounded-md border" data-entity-card={e.id} data-testid={`card-entity-${e.countryId}`}>
            <button
              type="button"
              className="flex w-full flex-wrap items-center gap-2 px-3 py-2 text-left"
              onClick={() => setOpenId(open ? null : e.id)}
              aria-expanded={open}
              data-testid={`button-entity-toggle-${e.countryId}`}
            >
              <ChevronDown className={`h-4 w-4 shrink-0 transition-transform ${open ? "" : "-rotate-90"}`} />
              <span className="font-medium">{e.countryName ?? e.countryId}</span>
              <span className="min-w-0 flex-1 truncate text-sm text-muted-foreground">{e.legalName}</span>
              <EntityStatusBadge status={e.status} />
            </button>
            {open && (
              <div className="border-t p-3">
                <EntityRequestForm data={data} entity={e} countryId={e.countryId} businessId={businessId} onEditProfile={onEditProfile} />
              </div>
            )}
          </div>
        );
      })}

      {canStartNew && newCountryId !== null && (
        <div className="rounded-md border border-dashed p-3 space-y-3" data-testid="card-entity-new">
          <div className="flex flex-wrap items-end gap-3">
            <div className="space-y-1">
              <Label htmlFor="entity-new-country">Country</Label>
              <Select value={newCountryId || undefined} onValueChange={setNewCountryId}>
                <SelectTrigger id="entity-new-country" className="w-64" data-testid="select-entity-new-country">
                  <SelectValue placeholder="Choose a country" />
                </SelectTrigger>
                <SelectContent>
                  {newCountries.map((c) => (
                    <SelectItem key={c.id} value={c.id}>{c.name}{c.isHome ? " (registration country)" : ""}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            {entities.length > 0 && (
              <Button type="button" variant="ghost" size="sm" onClick={() => setNewCountryId(null)} data-testid="button-entity-new-cancel">
                Cancel
              </Button>
            )}
          </div>
          {newCountries.length === 0 ? (
            <p className="text-sm text-muted-foreground">There is no other country to request.</p>
          ) : newCountryId ? (
            <EntityRequestForm
              key={newCountryId}
              data={data}
              entity={null}
              countryId={newCountryId}
              businessId={businessId}
              onEditProfile={onEditProfile}
              onSent={() => setNewCountryId(null)}
            />
          ) : null}
        </div>
      )}

      {!canStartNew && entities.length === 0 && (
        <p className="text-sm text-muted-foreground">No requests yet.</p>
      )}
    </div>
  );
}
