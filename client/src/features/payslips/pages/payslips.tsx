import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import "@uppy/core/dist/style.min.css";
import "@uppy/dashboard/dist/style.min.css";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { apiRequest } from "@/lib/queryClient";
import { ObjectUploader } from "@/components/shared/ObjectUploader";
import { WorkerCombobox } from "@/components/shared/pickers/WorkerCombobox";
import { BusinessCombobox } from "@/components/shared/pickers/BusinessCombobox";
import { PayslipDetailsModal } from "@/features/payslips/components/payslip-details-modal";
import { useToast } from "@/hooks/use-toast";
import { Upload, FileText, DollarSign, Calendar, Building2, Pencil, Trash2 } from "lucide-react";
import { DataPagination } from "@/components/ui/data-pagination";
import { usePagination } from "@/hooks/usePagination";
import type { UploadResult } from "@uppy/core";
import type { Payslip, Worker, Business, User, Country } from "@shared/schema";
import { usePageHeader } from "@/contexts/AuthenticatedLayoutContext";
import { useAuth } from "@/hooks/useAuth";
import { extractApiErrorMessage, isLoadFailure } from "@/lib/apiError";
import { LoadError } from "@/components/shared/LoadError";

type PayslipWithDetails = Payslip & {
  worker: Worker & { country: Country };
  business: Business;
  uploadedByUser: User;
  /** The business's own legal entity that issued it (SaaS), else null (SDP). */
  employerName?: string | null;
};

const payslipFormSchema = z.object({
  workerId: z.string().min(1, "Worker is required"),
  businessId: z.string().min(1, "Business is required"),
  // Currency is required on the payslips table.
  currency: z.string().min(1, "Currency is required"),
  payDate: z.string().min(1, "Pay date is required"),
  payPeriodStart: z.string().min(1, "Pay period start is required"),
  payPeriodEnd: z.string().min(1, "Pay period end is required"),
  grossTaxableWages: z.string().min(1, "Gross wages is required"),
  tax: z.string().min(1, "Tax is required"),
  netPay: z.string().min(1, "Net pay is required"),
  superannuation: z.string().optional(),
  providentFund: z.string().optional(),
  kiwiSaver: z.string().optional(),
  documentURL: z.string().optional(),
});

type PayslipFormData = z.infer<typeof payslipFormSchema>;

export default function PayslipsPage() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [uploadedFileURL, setUploadedFileURL] = useState<string>("");
  const [selectedPayslip, setSelectedPayslip] = useState<PayslipWithDetails | null>(null);
  
  const isInternal = (user as any)?.userType === 'sdp_internal';
  const isWorker = (user as any)?.userType === 'worker';
  const isBusiness = (user as any)?.userType === 'business_user';
  const ownBusinessId: string | undefined = (user as any)?.business?.id;
  // Business users with their own legal entity (SaaS) issue payslips for the
  // workers that entity employs; the server checks each worker.
  const { data: ownEntities = [] } = useQuery<any[]>({
    queryKey: ['/api/business-entities/usable', 'me'],
    queryFn: async () => (await apiRequest('GET', '/api/business-entities/usable')).json(),
    enabled: isBusiness,
    retry: false,
  });
  const canUpload = isInternal || (isBusiness && ownEntities.length > 0);
  const canManageRow = (p: PayslipWithDetails) => isInternal || (isBusiness && !!(p as any).businessEntityId);
  // Workers see a read-only view of their own payslips. SDP can upload/edit/delete;
  // a business only the payslips its own entity issued.
  usePageHeader(
    "Payslips",
    isInternal ? "Upload and manage worker payslips"
      : canUpload ? "Your workers' payslips, including those your own entity issues"
      : isBusiness ? "Your workers' payslips" : "View your payslips"
  );

  const form = useForm<PayslipFormData>({
    resolver: zodResolver(payslipFormSchema),
    defaultValues: {
      currency: "AUD",
      payDate: "",
      payPeriodStart: "",
      payPeriodEnd: "",
      grossTaxableWages: "",
      tax: "",
      netPay: "",
      superannuation: "0",
      providentFund: "0",
      kiwiSaver: "0",
      documentURL: "",
    },
  });

  // Fetch payslips for SDP internal users
  const { data: payslips = [], isLoading: isLoadingPayslips, error: payslipsError, refetch: refetchPayslips } = useQuery<PayslipWithDetails[]>({
    queryKey: ["/api/payslips"],
  });

  // Client-side pagination — 10 rows per page. Volume is typically per-worker
  // (small) or per-country (medium); server-side can be added later if it grows.
  const {
    pageItems: pagedPayslips,
    page: payslipsPage,
    setPage: setPayslipsPage,
    pageSize: payslipsPageSize,
    totalPages: payslipsTotalPages,
    totalItems: payslipsTotalItems,
  } = usePagination(payslips, { pageSize: 10 });

  // Worker + Business pickers fetch their own data via the shared
  // WorkerCombobox / BusinessCombobox components. No page-level fetch needed
  // here — the pickers handle search + pagination internally and won't
  // pre-load every worker on mount (previously /api/workers returned the
  // full list which doesn't scale at 1000+ workers).

  // Track which row is being edited. `null` → create mode.
  const [editingPayslipId, setEditingPayslipId] = useState<string | null>(null);
  // Seeded into the WorkerCombobox so the trigger shows the existing worker
  // name on edit without waiting for the workers list to fetch.
  const [editingWorkerSeed, setEditingWorkerSeed] = useState<{ id: string; firstName?: string; lastName?: string; email?: string } | null>(null);

  const createPayslipMutation = useMutation({
    mutationFn: async (data: PayslipFormData) => {
      // apiRequest signature is (method, url, data). When editingPayslipId
      // is set we PATCH the existing row; otherwise POST a new one.
      if (editingPayslipId) {
        return await apiRequest("PATCH", `/api/payslips/${editingPayslipId}`, data);
      }
      return await apiRequest("POST", "/api/payslips", data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/payslips"] });
      toast({
        title: "Success",
        description: editingPayslipId ? "Payslip updated" : "Payslip uploaded and processed successfully",
      });
      setIsDialogOpen(false);
      setEditingPayslipId(null);
      setEditingWorkerSeed(null);
      form.reset();
      setUploadedFileURL("");
    },
    onError: (error) => {
      toast({
        title: "Error",
        description: error.message || "Failed to save payslip",
        variant: "destructive",
      });
    },
  });

  const deletePayslipMutation = useMutation({
    mutationFn: async (id: string) => apiRequest("DELETE", `/api/payslips/${id}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/payslips"] });
      toast({ title: "Payslip deleted" });
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error?.message || "Failed to delete payslip",
        variant: "destructive",
      });
    },
  });

  // Open the upload dialog pre-filled with an existing payslip's values.
  const openEditDialog = (payslip: PayslipWithDetails) => {
    setEditingPayslipId(payslip.id);
    setUploadedFileURL(payslip.payslipFileUrl ?? "");
    // Seed the worker combobox so its trigger shows "First Last" right away.
    setEditingWorkerSeed(
      payslip.worker
        ? {
            id: payslip.worker.id,
            firstName: payslip.worker.firstName,
            lastName: payslip.worker.lastName,
            email: (payslip.worker as any).email,
          }
        : null,
    );
    form.reset({
      workerId: payslip.workerId,
      businessId: payslip.businessId,
      currency: payslip.currency || "AUD",
      payDate: payslip.payDate ? String(payslip.payDate).slice(0, 10) : "",
      payPeriodStart: payslip.payPeriodStart ? String(payslip.payPeriodStart).slice(0, 10) : "",
      payPeriodEnd: payslip.payPeriodEnd ? String(payslip.payPeriodEnd).slice(0, 10) : "",
      grossTaxableWages: String(payslip.grossTaxableWages ?? ""),
      tax: String(payslip.tax ?? ""),
      netPay: String(payslip.netPay ?? ""),
      superannuation: String(payslip.superannuation ?? "0"),
      providentFund: String(payslip.providentFund ?? "0"),
      kiwiSaver: String(payslip.kiwiSaver ?? "0"),
      documentURL: payslip.payslipFileUrl ?? "",
    });
    setIsDialogOpen(true);
  };

  const handleDelete = (payslip: PayslipWithDetails) => {
    if (!window.confirm(`Delete payslip for ${payslip.worker.firstName} ${payslip.worker.lastName}? This can't be undone.`)) return;
    deletePayslipMutation.mutate(payslip.id);
  };

  const handleGetUploadParameters = async () => {
    const res = await apiRequest("POST", "/api/objects/upload");
    const response = (await res.json()) as { uploadURL: string };
    return {
      method: "PUT" as const,
      url: response.uploadURL,
    };
  };

  const handleUploadComplete = async (result: UploadResult<Record<string, unknown>, Record<string, unknown>>) => {
    if (result.successful && result.successful.length > 0) {
      const uploadURL = result.successful[0].uploadURL;
      if (uploadURL) {
        setUploadedFileURL(uploadURL);
        form.setValue("documentURL", uploadURL);
        
        // Set ACL policy for the uploaded document
        try {
          await apiRequest("PUT", "/api/payslip-documents", { payslipURL: uploadURL });
          toast({
            title: "File uploaded",
            description: "Payslip document uploaded successfully",
          });
        } catch (error) {
          setUploadedFileURL("");
          form.setValue("documentURL", "");
          toast({
            title: "File not accepted",
            description: extractApiErrorMessage(error, "Upload the document again."),
            variant: "destructive",
          });
        }
      }
    }
  };

  const onSubmit = (data: PayslipFormData) => {
    if (!uploadedFileURL) {
      toast({
        title: "Missing document",
        description: "Please upload a payslip document first",
        variant: "destructive",
      });
      return;
    }
    
    createPayslipMutation.mutate({
      ...data,
      documentURL: uploadedFileURL,
    });
  };

  const formatCurrency = (amount: string, currency: string = "USD") => {
    const num = parseFloat(amount) || 0;
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: currency,
    }).format(num);
  };

  const formatDate = (dateStr: string | Date) => {
    return new Date(dateStr).toLocaleDateString();
  };

  if (isLoadingPayslips) {
    return (
      <div className="container mx-auto p-6">
        <div className="animate-pulse space-y-4">
          <div className="h-8 bg-gray-200 rounded w-1/4"></div>
          <div className="h-64 bg-gray-200 rounded"></div>
        </div>
      </div>
    );
  }

  return (
    <div className="container mx-auto p-6 space-y-6">
        <div className="flex justify-end">
        <Dialog
          open={isDialogOpen}
          onOpenChange={(open) => {
            setIsDialogOpen(open);
            // A business always uploads for itself.
            if (open && isBusiness && ownBusinessId && !form.getValues('businessId')) {
              form.setValue('businessId', ownBusinessId);
            }
            if (!open) {
              setEditingPayslipId(null);
              setEditingWorkerSeed(null);
              form.reset();
              setUploadedFileURL("");
            }
          }}
        >
          {/* SDP, or a business for workers its own legal entity employs. */}
          {canUpload && (
            <DialogTrigger asChild>
              <Button className="flex items-center gap-2">
                <Upload className="w-4 h-4" />
                Upload Payslip
              </Button>
            </DialogTrigger>
          )}
          <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>{editingPayslipId ? 'Edit Payslip' : 'Upload New Payslip'}</DialogTitle>
              <DialogDescription>
                {editingPayslipId
                  ? 'Update payslip details. Replace the document only if needed.'
                  : 'Upload a payslip document and extract the financial data for analytics'}
              </DialogDescription>
            </DialogHeader>
            
            <Form {...form}>
              <form onSubmit={form.handleSubmit(onSubmit as any)} className="space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  {/* Business first (required). Selection narrows the Worker
                      combobox below. Searchable + paginated for large datasets. */}
                  <FormField
                    control={form.control}
                    name="businessId"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Business</FormLabel>
                        <FormControl>
                          {isBusiness ? (
                            <Input value={(user as any)?.business?.name || ''} disabled data-testid="input-payslip-own-business" />
                          ) : (
                          <BusinessCombobox
                            value={field.value || null}
                            onChange={(id) => {
                              field.onChange(id ?? '');
                              // Clear the worker selection whenever the business
                              // changes — the old worker may no longer be in the
                              // narrowed list.
                              form.setValue('workerId', '');
                            }}
                            placeholder="Select business…"
                            testId="select-payslip-business"
                          />
                          )}
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="workerId"
                    render={({ field }) => {
                      const selectedBusinessId = form.watch('businessId');
                      return (
                        <FormItem>
                          <FormLabel>Worker</FormLabel>
                          <FormControl>
                            <WorkerCombobox
                              value={field.value}
                              onChange={(id) => field.onChange(id)}
                              businessId={selectedBusinessId || undefined}
                              disabled={!selectedBusinessId}
                              placeholder={selectedBusinessId ? 'Select worker…' : 'Select business first'}
                              testId="select-payslip-worker"
                              // Seed the label when opening the Edit dialog —
                              // otherwise the trigger reads "Select worker…"
                              // until the user opens the popover.
                              initialWorker={editingWorkerSeed}
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      );
                    }}
                  />
                </div>

                <div className="space-y-4">
                  <div>
                    <Label>Payslip Document</Label>
                    <ObjectUploader
                      maxNumberOfFiles={1}
                      maxFileSize={10485760} // 10MB
                      onGetUploadParameters={handleGetUploadParameters}
                      onComplete={handleUploadComplete}
                      buttonClassName="w-full mt-2"
                    >
                      <div className="flex items-center gap-2">
                        <FileText className="w-4 h-4" />
                        {uploadedFileURL ? "Change Document" : "Upload Payslip Document"}
                      </div>
                    </ObjectUploader>
                    {uploadedFileURL && (
                      <p className="text-sm text-green-600 mt-1">Document uploaded successfully</p>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-4">
                  <FormField
                    control={form.control}
                    name="payDate"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Pay Date</FormLabel>
                        <FormControl>
                          <Input type="date" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="payPeriodStart"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Period Start</FormLabel>
                        <FormControl>
                          <Input type="date" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="payPeriodEnd"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Period End</FormLabel>
                        <FormControl>
                          <Input type="date" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <FormField
                    control={form.control}
                    name="grossTaxableWages"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Gross Taxable Wages</FormLabel>
                        <FormControl>
                          <Input placeholder="0.00" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  
                  <FormField
                    control={form.control}
                    name="tax"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Tax</FormLabel>
                        <FormControl>
                          <Input placeholder="0.00" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <FormField
                    control={form.control}
                    name="netPay"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Net Pay</FormLabel>
                        <FormControl>
                          <Input placeholder="0.00" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="currency"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Currency</FormLabel>
                        <Select onValueChange={field.onChange} value={field.value}>
                          <FormControl>
                            <SelectTrigger data-testid="select-payslip-currency">
                              <SelectValue placeholder="Currency" />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent>
                            <SelectItem value="AUD">AUD</SelectItem>
                            <SelectItem value="NZD">NZD</SelectItem>
                            <SelectItem value="USD">USD</SelectItem>
                            <SelectItem value="GBP">GBP</SelectItem>
                            <SelectItem value="EUR">EUR</SelectItem>
                            <SelectItem value="SGD">SGD</SelectItem>
                            <SelectItem value="INR">INR</SelectItem>
                            <SelectItem value="PHP">PHP</SelectItem>
                            <SelectItem value="CAD">CAD</SelectItem>
                          </SelectContent>
                        </Select>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>

                <div className="grid grid-cols-3 gap-4">
                  <FormField
                    control={form.control}
                    name="superannuation"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Superannuation (AU)</FormLabel>
                        <FormControl>
                          <Input placeholder="0.00" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  
                  <FormField
                    control={form.control}
                    name="providentFund"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Provident Fund (SG/IN)</FormLabel>
                        <FormControl>
                          <Input placeholder="0.00" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  
                  <FormField
                    control={form.control}
                    name="kiwiSaver"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>KiwiSaver (NZ)</FormLabel>
                        <FormControl>
                          <Input placeholder="0.00" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>

                <div className="flex justify-end space-x-2 pt-4">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setIsDialogOpen(false)}
                  >
                    Cancel
                  </Button>
                  <Button
                    type="submit"
                    disabled={createPayslipMutation.isPending || !uploadedFileURL}
                  >
                    {createPayslipMutation.isPending
                      ? (editingPayslipId ? "Saving…" : "Uploading…")
                      : (editingPayslipId ? "Save Changes" : "Upload Payslip")}
                  </Button>
                </div>
              </form>
            </Form>
          </DialogContent>
        </Dialog>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Payslips</CardTitle>
            <FileText className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{payslips.length}</div>
            <p className="text-xs text-muted-foreground">Processed this period</p>
          </CardContent>
        </Card>
        
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Countries</CardTitle>
            <Building2 className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {new Set(payslips.map(p => p.worker.country.id)).size}
            </div>
            <p className="text-xs text-muted-foreground">Active countries</p>
          </CardContent>
        </Card>
        
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">This Month</CardTitle>
            <Calendar className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {payslips.filter(p => {
                const payDate = new Date(p.payDate);
                const now = new Date();
                return payDate.getMonth() === now.getMonth() && payDate.getFullYear() === now.getFullYear();
              }).length}
            </div>
            <p className="text-xs text-muted-foreground">Payslips processed</p>
          </CardContent>
        </Card>
        
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Payroll</CardTitle>
            <DollarSign className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {formatCurrency(
                payslips
                  .filter(p => {
                    const payDate = new Date(p.payDate);
                    const now = new Date();
                    return payDate.getMonth() === now.getMonth() && payDate.getFullYear() === now.getFullYear();
                  })
                  .reduce((sum, p) => sum + (parseFloat(p.netPay) || 0), 0)
                  .toString()
              )}
            </div>
            <p className="text-xs text-muted-foreground">This month</p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Recent Payslips</CardTitle>
          <CardDescription>
            All uploaded payslips across your accessible countries
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Worker</TableHead>
                <TableHead>Business</TableHead>
                <TableHead>Country</TableHead>
                <TableHead>Pay Date</TableHead>
                <TableHead>Pay Period</TableHead>
                <TableHead>Gross Wages</TableHead>
                <TableHead>Tax</TableHead>
                <TableHead>Net Pay</TableHead>
                <TableHead>Uploaded By</TableHead>
                {canUpload && <TableHead className="text-right">Actions</TableHead>}
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoadFailure(payslipsError) ? (
                <TableRow>
                  <TableCell colSpan={canUpload ? 10 : 9}>
                    <LoadError error={payslipsError} fallback="Could not load payslips." onRetry={() => refetchPayslips()} />
                  </TableCell>
                </TableRow>
              ) : payslips.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={canUpload ? 10 : 9} className="text-center text-muted-foreground py-8">
                    {isWorker || (isBusiness && !canUpload)
                      ? "No payslips yet."
                      : "No payslips uploaded yet. Upload your first payslip to get started."}
                  </TableCell>
                </TableRow>
              ) : (
                pagedPayslips.map((payslip) => (
                  <TableRow
                    key={payslip.id}
                    className="cursor-pointer hover:bg-muted/40"
                    onClick={() => setSelectedPayslip(payslip)}
                    data-testid={`row-payslip-${payslip.id}`}
                  >
                    <TableCell className="font-medium">
                      {payslip.worker.firstName} {payslip.worker.lastName}
                    </TableCell>
                    <TableCell>
                      {payslip.business?.name}
                      {payslip.employerName && (
                        <div className="text-xs text-muted-foreground" data-testid={`text-payslip-employer-${payslip.id}`}>
                          Issued by {payslip.employerName}
                        </div>
                      )}
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline">
                        {payslip.worker.country.code}
                      </Badge>
                    </TableCell>
                    <TableCell>{formatDate(payslip.payDate)}</TableCell>
                    <TableCell className="text-sm">
                      {formatDate(payslip.payPeriodStart)} - {formatDate(payslip.payPeriodEnd)}
                    </TableCell>
                    <TableCell>
                      {formatCurrency(payslip.grossTaxableWages, payslip.worker.country.currency)}
                    </TableCell>
                    <TableCell>
                      {formatCurrency(payslip.tax, payslip.worker.country.currency)}
                    </TableCell>
                    <TableCell className="font-medium">
                      {formatCurrency(payslip.netPay, payslip.worker.country.currency)}
                    </TableCell>
                    <TableCell className="text-sm text-muted-foreground">
                      {payslip.uploadedByUser.firstName || payslip.uploadedByUser.email}
                    </TableCell>
                    {/* Actions: SDP on every row, a business on rows its own entity issued. */}
                    {canUpload && (
                      <TableCell className="text-right" onClick={(e) => e.stopPropagation()}>
                        {canManageRow(payslip) && (
                        <div className="flex justify-end gap-1">
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8"
                            onClick={(e) => { e.stopPropagation(); openEditDialog(payslip); }}
                            data-testid={`button-edit-payslip-${payslip.id}`}
                            title="Edit payslip"
                          >
                            <Pencil className="h-4 w-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8 text-red-600 hover:text-red-700 hover:bg-red-50"
                            onClick={(e) => { e.stopPropagation(); handleDelete(payslip); }}
                            disabled={deletePayslipMutation.isPending}
                            data-testid={`button-delete-payslip-${payslip.id}`}
                            title="Delete payslip"
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                        )}
                      </TableCell>
                    )}
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>

          {payslips.length > 0 && (
            <div className="mt-4">
              <DataPagination
                page={payslipsPage}
                totalPages={payslipsTotalPages}
                totalItems={payslipsTotalItems}
                pageSize={payslipsPageSize}
                onPageChange={setPayslipsPage}
                label="payslips"
              />
            </div>
          )}
        </CardContent>
      </Card>

      <PayslipDetailsModal
        payslip={selectedPayslip}
        open={!!selectedPayslip}
        onOpenChange={(open) => { if (!open) setSelectedPayslip(null); }}
      />
    </div>
  );
}