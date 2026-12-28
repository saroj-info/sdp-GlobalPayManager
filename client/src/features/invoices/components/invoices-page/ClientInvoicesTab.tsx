import { CheckCircle, FileText, Plus, Globe, LayoutGrid, List, Clock, DollarSign } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { DataPagination } from "@/components/ui/data-pagination";
import { Loader } from "@/components/ui/loader";
import { Table, TableHeader, TableRow, TableHead, TableBody, TableCell } from "@/components/ui/table";
import { TabsContent } from "@/components/ui/tabs";
import { InvoicePayPeriodNote } from "@/features/invoices/components/invoice-pay-period";
import { InvoiceParties } from "@/features/invoices/components/invoices-page/InvoiceParties";
import { statusIcons } from "@/features/invoices/components/invoices-page/statusIcons";
import { statusColors, type InvoiceSource } from "@/features/invoices/lib/invoicesPage";
import type { InvoicesPageState } from "@/features/invoices/hooks/useInvoicesPage";
import { LoadError } from "@/components/shared/LoadError";
import { isLoadFailure } from "@/lib/apiError";

export function ClientInvoicesTab({ page }: { page: InvoicesPageState }) {
  const {
    isClientInvoicesLoading, clientInvoices, clientViewMode, setClientViewMode, clientPagination,
    setSelectedInvoiceForDetails, formatDate, INVOICES_PAGE_SIZE, clientInvoicesError, refetchClientInvoices,
  } = page;

  return (
    <TabsContent value="client" className="mt-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-4">
        <div>
          <p className="text-sm text-gray-600">
            Invoices billed to your host clients — includes auto-generated invoices from approved timesheets and any manually created invoices.
          </p>
          <div className="flex items-center gap-3 mt-2">
            <span className="inline-flex items-center gap-1 text-xs text-purple-700 bg-purple-50 border border-purple-200 rounded px-2 py-0.5">
              <CheckCircle className="h-3 w-3" /> Auto-generated from timesheet
            </span>
            <span className="inline-flex items-center gap-1 text-xs text-indigo-700 bg-indigo-50 border border-indigo-200 rounded px-2 py-0.5">
              <FileText className="h-3 w-3" /> Manually created
            </span>
          </div>
        </div>
        <Button
          size="sm"
          onClick={() => window.location.href = '/invoices/new-client'}
          data-testid="button-new-client-invoice"
          className="bg-indigo-600 hover:bg-indigo-700"
        >
          <Plus className="h-4 w-4 mr-2" />
          New Client Invoice
        </Button>
      </div>
      {isClientInvoicesLoading ? (
        <Loader fullPage label="Loading client invoices" />
      ) : isLoadFailure(clientInvoicesError) ? (
        <LoadError error={clientInvoicesError} fallback="Could not load client invoices." onRetry={() => refetchClientInvoices()} />
      ) : clientInvoices.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center">
            <Globe className="w-12 h-12 text-gray-300 mx-auto mb-4" />
            <h3 className="text-lg font-medium text-gray-900 mb-2">No client invoices yet</h3>
            <p className="text-gray-500 text-sm mb-4">
              Client invoices are auto-generated when you approve timesheets for workers on "Invoice Through Platform" contracts.
              You can also create them manually below.
            </p>
            <Button
              size="sm"
              onClick={() => window.location.href = '/invoices/new-client'}
              className="bg-indigo-600 hover:bg-indigo-700"
            >
              <Plus className="h-4 w-4 mr-2" />
              Create Client Invoice Manually
            </Button>
          </CardContent>
        </Card>
      ) : (
        <>
          {/* Grid/List toggle for client invoices */}
          <div className="flex justify-end mb-3">
            <div className="flex items-center border rounded-lg p-0.5">
              <Button
                variant={clientViewMode === 'card' ? 'default' : 'ghost'}
                size="sm"
                className="h-7 w-7 p-0"
                onClick={() => setClientViewMode('card')}
                data-testid="client-view-card"
                title="Card view"
              >
                <LayoutGrid className="h-4 w-4" />
              </Button>
              <Button
                variant={clientViewMode === 'list' ? 'default' : 'ghost'}
                size="sm"
                className="h-7 w-7 p-0"
                onClick={() => setClientViewMode('list')}
                data-testid="client-view-list"
                title="List view"
              >
                <List className="h-4 w-4" />
              </Button>
            </div>
          </div>

          {clientViewMode === 'list' ? (
            <div className="rounded-md border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Invoice #</TableHead>
                    <TableHead>Type</TableHead>
                    <TableHead>Billed To</TableHead>
                    <TableHead>Worker / Role</TableHead>
                    <TableHead>Period</TableHead>
                    <TableHead>Amount</TableHead>
                    <TableHead>Due Date</TableHead>
                    <TableHead>Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {clientPagination.pageItems.map((invoice: any) => {
                    const isAutoGenerated = invoice.invoiceCategory === 'customer_billing';
                    return (
                      <TableRow key={invoice.id}>
                        <TableCell className="font-medium text-sm">{invoice.invoiceNumber}</TableCell>
                        <TableCell>
                          {isAutoGenerated ? (
                            <Badge className="bg-purple-100 text-purple-700 text-xs">Auto</Badge>
                          ) : (
                            <Badge className="bg-indigo-100 text-indigo-700 text-xs">Manual</Badge>
                          )}
                        </TableCell>
                        <TableCell className="text-sm">{invoice.toBusiness?.name || '—'}</TableCell>
                        <TableCell className="text-sm">
                          {invoice.worker ? (
                            <div>
                              <div className="font-medium">{invoice.worker.firstName} {invoice.worker.lastName}</div>
                              {invoice.contract?.jobTitle && <div className="text-xs text-muted-foreground truncate max-w-[160px]">{invoice.contract.jobTitle}</div>}
                            </div>
                          ) : '—'}
                        </TableCell>
                        <TableCell className="text-sm">
                          {invoice.timesheet ? (
                            <div>
                              <div>{new Date(invoice.timesheet.periodStart).toLocaleDateString()} – {new Date(invoice.timesheet.periodEnd).toLocaleDateString()}</div>
                              <div className="text-xs text-muted-foreground">
                                {parseFloat(invoice.timesheet.totalDays || '0') > 0
                                  ? `${parseFloat(invoice.timesheet.totalDays).toFixed(1)}d`
                                  : `${parseFloat(invoice.timesheet.totalHours || '0').toFixed(1)}h`}
                              </div>
                              <InvoicePayPeriodNote payPeriod={invoice.payPeriod} status={invoice.status} />
                            </div>
                          ) : invoice.periodStart ? `${new Date(invoice.periodStart).toLocaleDateString()} – ${new Date(invoice.periodEnd).toLocaleDateString()}` : '—'}
                        </TableCell>
                        <TableCell className="text-sm font-medium">{invoice.currency} {parseFloat(invoice.totalAmount || '0').toFixed(2)}</TableCell>
                        <TableCell className="text-sm">{invoice.dueDate ? new Date(invoice.dueDate).toLocaleDateString() : '—'}</TableCell>
                        <TableCell>
                          <Badge className={
                            invoice.status === 'paid' ? 'bg-green-100 text-green-800 text-xs' :
                            invoice.status === 'sent' ? 'bg-blue-100 text-blue-800 text-xs' :
                            invoice.status === 'overdue' ? 'bg-red-100 text-red-800 text-xs' :
                            'bg-gray-100 text-gray-700 text-xs'
                          }>
                            {invoice.status}
                          </Badge>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          ) : (
        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {clientPagination.pageItems.map((invoice: any) => {
            const isAutoGenerated = invoice.invoiceCategory === 'customer_billing';
            const StatusIcon = statusIcons[invoice.status as keyof typeof statusIcons] || FileText;
            const totalLabel = invoice.timesheet
              ? (parseFloat(invoice.timesheet.totalDays || '0') > 0
                  ? `${parseFloat(invoice.timesheet.totalDays).toFixed(1)}d`
                  : `${parseFloat(invoice.timesheet.totalHours || '0').toFixed(1)}h`)
              : null;
            return (
              <Card
                key={invoice.id}
                className="hover:shadow-md hover:border-primary/30 transition-all cursor-pointer"
                data-testid={`client-invoice-${invoice.id}`}
                onClick={() => setSelectedInvoiceForDetails(invoice)}
              >
                <CardHeader className="pb-3">
                  <div className="flex items-center justify-between">
                    <CardTitle className="text-lg">{invoice.invoiceNumber}</CardTitle>
                    <Badge className={statusColors[invoice.status as keyof typeof statusColors] || 'bg-gray-100 text-gray-700'}>
                      <StatusIcon className="h-3 w-3 mr-1" />
                      {invoice.status}
                    </Badge>
                  </div>
                  <CardDescription className="flex items-center gap-2 mt-1">
                    {isAutoGenerated ? (
                      <Badge className="bg-purple-100 text-purple-700 text-[10px] py-0">Auto-generated</Badge>
                    ) : (
                      <Badge className="bg-indigo-100 text-indigo-700 text-[10px] py-0">Manual</Badge>
                    )}
                    <span className="text-xs text-secondary-500">{formatDate(invoice.invoiceDate)}</span>
                  </CardDescription>
                </CardHeader>

                <CardContent className="space-y-4">
                  <InvoiceParties
                    invoice={invoice}
                    source={(invoice.invoiceCategory as InvoiceSource) || 'business_to_client'}
                  />
                  {isAutoGenerated && (
                    <div className="rounded-md border border-purple-200 bg-purple-50/70 px-3 py-2 text-xs text-purple-900">
                      <span className="font-semibold">Collected by SDP</span> from {invoice.toBusiness?.name || 'the host client'}.
                      Your margin will be settled with you separately.
                    </div>
                  )}
                  <div className="space-y-2">
                    {invoice.worker && (
                      <div className="flex justify-between text-sm">
                        <span className="text-secondary-600">Worker:</span>
                        <span className="font-medium truncate max-w-[60%] text-right">{invoice.worker.firstName} {invoice.worker.lastName}</span>
                      </div>
                    )}
                    {invoice.contract?.jobTitle && (
                      <div className="flex justify-between text-sm">
                        <span className="text-secondary-600">Role:</span>
                        <span className="truncate max-w-[60%] text-right">{invoice.contract.jobTitle}</span>
                      </div>
                    )}
                    {(invoice.timesheet || invoice.periodStart) && (
                      <div className="flex justify-between text-sm">
                        <span className="text-secondary-600">Period:</span>
                        <span>
                          {invoice.timesheet
                            ? `${formatDate(invoice.timesheet.periodStart)} – ${formatDate(invoice.timesheet.periodEnd)}`
                            : `${formatDate(invoice.periodStart)} – ${formatDate(invoice.periodEnd)}`}
                          <InvoicePayPeriodNote payPeriod={invoice.payPeriod} status={invoice.status} />
                        </span>
                      </div>
                    )}
                    {totalLabel && (
                      <div className="flex justify-between text-sm">
                        <span className="text-secondary-600">Time Logged:</span>
                        <span>{totalLabel}</span>
                      </div>
                    )}
                    {(() => {
                      // Read the rate from the stored invoice snapshot, not the live
                      // contract — otherwise renegotiation rewrites historical invoices.
                      const firstLi = (invoice as any).lineItems?.[0];
                      const frozenUnitPrice = firstLi?.unitPrice ? parseFloat(firstLi.unitPrice) : null;
                      if (frozenUnitPrice === null || !Number.isFinite(frozenUnitPrice)) return null;
                      const rt = invoice.contract?.rateType;
                      const unit = rt === 'daily' ? 'day' : rt === 'hourly' ? 'hr' : (rt || 'unit');
                      return (
                        <div className="flex justify-between text-sm">
                          <span className="text-secondary-600">Client Rate:</span>
                          <span>{invoice.currency} {frozenUnitPrice.toFixed(2)}/{unit}</span>
                        </div>
                      );
                    })()}
                    <div className="flex justify-between text-sm">
                      <span className="text-secondary-600">Invoice Date:</span>
                      <span>{invoice.invoiceDate ? formatDate(invoice.invoiceDate) : '—'}</span>
                    </div>
                    <div className="flex justify-between text-sm">
                      <span className="text-secondary-600">Due Date:</span>
                      <span>{invoice.dueDate ? formatDate(invoice.dueDate) : '—'}</span>
                    </div>
                    {invoice.lineItems && invoice.lineItems.length > 0 && (
                      <div className="flex justify-between text-sm">
                        <span className="text-secondary-600">Line Items:</span>
                        <span>{invoice.lineItems.length}</span>
                      </div>
                    )}
                    {parseFloat(invoice.gstVatAmount || '0') > 0 && (
                      <div className="flex justify-between text-sm">
                        <span className="text-secondary-600">GST/VAT ({parseFloat(invoice.gstVatRate || '0').toFixed(0)}%):</span>
                        <span>{invoice.currency} {parseFloat(invoice.gstVatAmount).toFixed(2)}</span>
                      </div>
                    )}
                    <div className="flex justify-between font-medium pt-2 border-t">
                      <span>Total Amount:</span>
                      <span className="text-primary-600">{invoice.currency} {parseFloat(invoice.totalAmount || '0').toFixed(2)}</span>
                    </div>
                  </div>

                  {invoice.description && (
                    <div className="text-xs text-secondary-600 bg-secondary-50 rounded p-2">
                      {invoice.description}
                    </div>
                  )}

                  <div className="flex flex-wrap gap-1.5">
                    {(invoice.timesheetId || invoice.payPeriod) && (
                      <Badge variant="outline" className="text-xs">
                        <Clock className="h-3 w-3 mr-1" />From Timesheet
                      </Badge>
                    )}
                    {invoice.contract?.billingMode && (
                      <Badge variant="outline" className="text-xs capitalize">
                        {String(invoice.contract.billingMode).replace(/_/g, ' ')}
                      </Badge>
                    )}
                    {isAutoGenerated && invoice.suggestedMargin && parseFloat(invoice.suggestedMargin) > 0 && (
                      <Badge variant="outline" className="text-xs text-green-700 border-green-200">
                        <DollarSign className="h-3 w-3 mr-0.5" />
                        Margin: {invoice.currency} {parseFloat(invoice.suggestedMargin).toFixed(2)}
                      </Badge>
                    )}
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
        )}
        </>
      )}
      <DataPagination
        page={clientPagination.page}
        totalPages={clientPagination.totalPages}
        totalItems={clientPagination.totalItems}
        pageSize={INVOICES_PAGE_SIZE}
        onPageChange={clientPagination.setPage}
        label="invoices"
      />
    </TabsContent>
  );
}
