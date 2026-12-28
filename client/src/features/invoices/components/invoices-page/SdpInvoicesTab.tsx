import { LayoutGrid, List, FileText, Globe, CreditCard, Clock, CheckCircle, Building } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { DataPagination } from "@/components/ui/data-pagination";
import { Loader } from "@/components/ui/loader";
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "@/components/ui/select";
import { Table, TableHeader, TableRow, TableHead, TableBody, TableCell } from "@/components/ui/table";
import { TabsContent } from "@/components/ui/tabs";
import { InvoicePayPeriodNote } from "@/features/invoices/components/invoice-pay-period";
import { InvoiceParties } from "@/features/invoices/components/invoices-page/InvoiceParties";
import { statusIcons } from "@/features/invoices/components/invoices-page/statusIcons";
import {
  statusColors,
  type InvoiceSource,
  formatLineItemDescription,
} from "@/features/invoices/lib/invoicesPage";
import type { InvoicesPageState } from "@/features/invoices/hooks/useInvoicesPage";
import { LoadError } from "@/components/shared/LoadError";
import { isLoadFailure } from "@/lib/apiError";

export function SdpInvoicesTab({ page }: { page: InvoicesPageState }) {
  const {
    sdpViewMode, setSdpViewMode, sdpSortBy, setSdpSortBy, isSdpLoading, sdpPagination,
    formatDate, setSelectedInvoiceForPayment, setShowPaymentModal, setSelectedInvoiceForDetails,
    isHostClientBusiness, formatCurrency, sortedSdpInvoices, INVOICES_PAGE_SIZE, sdpInvoicesError, refetchSdpInvoices,
  } = page;

  return (
    <TabsContent value="sdp" className="mt-6">
      <div className="rounded-md border border-amber-200 bg-amber-50/60 px-3 py-2 mb-4 text-sm text-amber-900">
        <span className="font-medium">Bills you owe.</span>{' '}
        Invoices addressed to your business — typically raised by an SDP Global Pay entity for employment services. Your business is the payer.
      </div>
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-4">
        <div className="text-sm text-gray-600">
          Invoices from SDP Global Pay for employment services
        </div>
    
        <div className="flex items-center gap-4">
          {/* View Toggle */}
          <div className="flex items-center border rounded-lg p-1">
            <Button
              variant={sdpViewMode === 'card' ? 'default' : 'ghost'}
              size="sm"
              onClick={() => setSdpViewMode('card')}
              className="h-8"
              data-testid="button-view-card-sdp"
            >
              <LayoutGrid className="h-4 w-4" />
            </Button>
            <Button
              variant={sdpViewMode === 'list' ? 'default' : 'ghost'}
              size="sm"
              onClick={() => setSdpViewMode('list')}
              className="h-8"
              data-testid="button-view-list-sdp"
            >
              <List className="h-4 w-4" />
            </Button>
          </div>

          {/* Sort Dropdown */}
          <Select value={sdpSortBy} onValueChange={(value: any) => setSdpSortBy(value)}>
            <SelectTrigger className="w-[180px]" data-testid="select-sort-by-sdp">
              <SelectValue placeholder="Sort by" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="date">Date Created</SelectItem>
              <SelectItem value="invoice_number">Invoice Number</SelectItem>
              <SelectItem value="country">Country</SelectItem>
              <SelectItem value="service">Service Type</SelectItem>
              <SelectItem value="amount">Amount</SelectItem>
              <SelectItem value="status">Status</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>
  
      {/* SDP Invoices Grid or List */}
      {isSdpLoading ? (
        <Loader fullPage label="Loading SDP invoices" />
      ) : isLoadFailure(sdpInvoicesError) ? (
        <LoadError error={sdpInvoicesError} fallback="Could not load SDP invoices." onRetry={() => refetchSdpInvoices()} />
      ) : (
        <>
          {sdpViewMode === 'list' ? (
            /* List View */
            <div className="rounded-md border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Invoice Number</TableHead>
                    <TableHead>Country</TableHead>
                    <TableHead>Service Type</TableHead>
                    <TableHead>Amount</TableHead>
                    <TableHead>Due Date</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {sdpPagination.pageItems.map((invoice: any) => {
                    const StatusIcon = statusIcons[invoice.status as keyof typeof statusIcons] || FileText;
                    return (
                      <TableRow key={invoice.id} data-testid={`row-sdp-invoice-${invoice.id}`}>
                        <TableCell>
                          <div className="font-medium" data-testid={`text-invoice-number-${invoice.id}`}>
                            {invoice.invoiceNumber}
                          </div>
                          <div className="text-xs text-gray-500">
                            {formatDate(invoice.invoiceDate)}
                          </div>
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center gap-1">
                            <Globe className="h-3 w-3 text-gray-400" />
                            {invoice.fromCountryName}
                          </div>
                        </TableCell>
                        <TableCell>
                          <span className="capitalize">{invoice.serviceType.replace('_', ' ')}</span>
                        </TableCell>
                        <TableCell>
                          <div className="font-medium">
                            {invoice.currency} {parseFloat(invoice.totalAmount).toFixed(2)}
                          </div>
                        </TableCell>
                        <TableCell>{formatDate(invoice.dueDate)}</TableCell>
                        <TableCell>
                          <Badge className={statusColors[invoice.status as keyof typeof statusColors] || "bg-gray-100 text-gray-800"}>
                            <StatusIcon className="h-3 w-3 mr-1" />
                            {invoice.status.replace('_', ' ')}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-right">
                          {(invoice.status === 'issued' || invoice.status === 'overdue') && (
                            <Button 
                              size="sm" 
                              className="bg-green-600 hover:bg-green-700"
                              data-testid={`button-pay-invoice-${invoice.id}`}
                              onClick={() => {
                                setSelectedInvoiceForPayment(invoice);
                                setShowPaymentModal(true);
                              }}
                            >
                              <CreditCard className="h-3 w-3 mr-1" />
                              Pay
                            </Button>
                          )}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          ) : (
            /* Card View */
            <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
              {sdpPagination.pageItems.map((invoice: any) => {
              const StatusIcon = statusIcons[invoice.status as keyof typeof statusIcons] || FileText;
          
              return (
                <Card
                  key={invoice.id}
                  className="hover:shadow-md hover:border-primary/30 transition-all cursor-pointer"
                  data-testid={`sdp-invoice-${invoice.id}`}
                  onClick={() => setSelectedInvoiceForDetails(invoice)}
                >
                  <CardHeader className="pb-3">
                    <div className="flex items-center justify-between">
                      <CardTitle className="text-lg">{invoice.invoiceNumber}</CardTitle>
                      <Badge className={statusColors[invoice.status as keyof typeof statusColors] || "bg-gray-100 text-gray-800"}>
                        <StatusIcon className="h-3 w-3 mr-1" />
                        {invoice.status.replace('_', ' ')}
                      </Badge>
                    </div>
                  </CardHeader>

                  <CardContent className="space-y-4">
                    <InvoiceParties
                      invoice={invoice}
                      source={((invoice as any).invoiceCategory as InvoiceSource) || 'sdp_services'}
                    />
                    <div className="space-y-2">
                      {/* Always-rendered "core info" rows. Empty fields show "—"
                          so every card has the same visual footprint, matching
                          the admin /sdp-invoices layout. */}
                      <div className="flex justify-between text-sm">
                        <span className="text-secondary-600">Worker:</span>
                        <span className="font-medium truncate max-w-[60%] text-right">
                          {(invoice as any).worker
                            ? `${(invoice as any).worker.firstName ?? ''} ${(invoice as any).worker.lastName ?? ''}`.trim() || '—'
                            : '—'}
                        </span>
                      </div>
                      <div className="flex justify-between text-sm">
                        <span className="text-secondary-600">Role:</span>
                        <span className="truncate max-w-[60%] text-right">
                          {(invoice as any).contract?.jobTitle || (invoice as any).contract?.contractName || '—'}
                        </span>
                      </div>
                      <div className="flex justify-between text-sm">
                        <span className="text-secondary-600">Period:</span>
                        <span>
                          {(invoice as any).timesheet
                            ? `${formatDate((invoice as any).timesheet.periodStart)} – ${formatDate((invoice as any).timesheet.periodEnd)}`
                            : ((invoice as any).periodStart && (invoice as any).periodEnd
                                ? `${formatDate((invoice as any).periodStart)} – ${formatDate((invoice as any).periodEnd)}`
                                : '—')}
                          <InvoicePayPeriodNote payPeriod={(invoice as any).payPeriod} status={invoice.status} />
                        </span>
                      </div>
                      <div className="flex justify-between text-sm">
                        <span className="text-secondary-600">Time Logged:</span>
                        <span>
                          {(invoice as any).timesheet ? (
                            <>
                              {parseFloat((invoice as any).timesheet.totalDays || '0') > 0
                                ? `${parseFloat((invoice as any).timesheet.totalDays).toFixed(1)}d`
                                : `${parseFloat((invoice as any).timesheet.totalHours || '0').toFixed(1)}h`}
                              {(invoice as any).timesheet.entryCount ? ` · ${(invoice as any).timesheet.entryCount} entries` : ''}
                            </>
                          ) : '—'}
                        </span>
                      </div>
                      {/*
                        Display the rate frozen at invoice-creation time:
                        - currency  → invoice.currency (snapshot column)
                        - rate      → first line item's unitPrice (stored row)
                        - unit      → invoice.contract.rateType (live; rarely changes)
                        This stops the displayed rate from shifting after the contract is renegotiated.
                      */}
                      {(() => {
                        const firstLi = (invoice as any).lineItems?.[0];
                        const frozenUnitPrice = firstLi?.unitPrice ? parseFloat(firstLi.unitPrice) : null;
                        if (frozenUnitPrice === null || !Number.isFinite(frozenUnitPrice)) return null;
                        const rt = (invoice as any).contract?.rateType;
                        const unit = rt === 'daily' ? 'day' : rt === 'hourly' ? 'hr' : (rt || 'unit');
                        return (
                          <div className="flex justify-between text-sm">
                            <span className="text-secondary-600">{isHostClientBusiness ? 'Billing Rate' : 'Worker Rate'}:</span>
                            <span>{invoice.currency} {frozenUnitPrice.toFixed(2)}/{unit}</span>
                          </div>
                        );
                      })()}
                      <div className="flex justify-between text-sm">
                        <span className="text-secondary-600">Service:</span>
                        <span className="capitalize text-right truncate max-w-[60%]">{invoice.serviceType.replace(/_/g, ' ')}</span>
                      </div>

                      <div className="flex justify-between text-sm">
                        <span className="text-secondary-600">Due Date:</span>
                        <span>{formatDate(invoice.dueDate)}</span>
                      </div>

                      {(invoice as any).contract?.paymentTerms && (
                        <div className="flex justify-between text-sm">
                          <span className="text-secondary-600">Payment Terms:</span>
                          <span>Net {(invoice as any).contract.paymentTerms}</span>
                        </div>
                      )}

                      <div className="flex justify-between text-sm">
                        <span className="text-secondary-600">Subtotal:</span>
                        <span>{invoice.currency} {parseFloat(invoice.subtotal).toFixed(2)}</span>
                      </div>

                      <div className="flex justify-between text-sm">
                        <span className="text-secondary-600">GST/VAT{invoice.gstVatRate ? ` (${parseFloat(invoice.gstVatRate).toFixed(0)}%)` : ''}:</span>
                        <span>{invoice.currency} {parseFloat(invoice.gstVatAmount).toFixed(2)}</span>
                      </div>

                      {(invoice as any).lineItems && (invoice as any).lineItems.length > 0 && (
                        <div className="pt-2 border-t">
                          <div className="text-sm font-medium text-secondary-900 mb-2">Line Items:</div>
                          <div className="space-y-2">
                            {(invoice as any).lineItems.map((item: any, index: number) => (
                              <div key={item.id || index} className="text-xs space-y-1 bg-gray-50 p-2 rounded">
                                <div className="font-medium break-words" title={item.description}>
                                  {formatLineItemDescription(item.description)}
                                </div>
                                <div className="flex justify-between text-secondary-600">
                                  <span>{item.quantity} × {formatCurrency(String(item.unitPrice), invoice.currency)}</span>
                                  <span className="font-medium text-secondary-900">{formatCurrency(String(item.amount), invoice.currency)}</span>
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      <div className="flex justify-between font-medium pt-2 border-t">
                        <span>Total Amount:</span>
                        <span className="text-primary-600">
                          {invoice.currency} {parseFloat(invoice.totalAmount).toFixed(2)}
                        </span>
                      </div>
                    </div>

                    {invoice.description && (
                      <div className="text-xs text-secondary-600 bg-secondary-50 rounded p-2">
                        {invoice.description}
                      </div>
                    )}

                    <div className="flex flex-wrap gap-1.5">
                      {invoice.isCrossBorder && (
                        <Badge variant="outline" className="text-xs text-blue-600">
                          <Globe className="h-3 w-3 mr-1" />Cross-Border
                        </Badge>
                      )}
                      {((invoice as any).timesheetId || (invoice as any).payPeriod) && (
                        <Badge variant="outline" className="text-xs">
                          <Clock className="h-3 w-3 mr-1" />From Timesheet
                        </Badge>
                      )}
                      {(invoice as any).contract?.billingMode && (
                        <Badge variant="outline" className="text-xs capitalize">
                          {String((invoice as any).contract.billingMode).replace(/_/g, ' ')}
                        </Badge>
                      )}
                      {(invoice as any).contract?.employmentType && (
                        <Badge variant="outline" className="text-xs capitalize">
                          {String((invoice as any).contract.employmentType).replace(/_/g, ' ')}
                        </Badge>
                      )}
                    </div>

                    {(invoice.status === 'issued' || invoice.status === 'overdue') && (
                      <Button
                        size="sm"
                        className="w-full bg-green-600 hover:bg-green-700"
                        data-testid={`button-pay-invoice-${invoice.id}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedInvoiceForPayment(invoice);
                          setShowPaymentModal(true);
                        }}
                      >
                        <CreditCard className="h-3 w-3 mr-1" />
                        Pay Invoice
                      </Button>
                    )}
                
                    {invoice.status === 'paid' && (
                      <div className="flex items-center justify-center py-2 text-green-600 text-sm">
                        <CheckCircle className="h-4 w-4 mr-1" />
                        Paid on {invoice.paidAt ? formatDate(invoice.paidAt) : 'N/A'}
                      </div>
                    )}
                  </CardContent>
                </Card>
              );
            })}
            </div>
          )}

          {sortedSdpInvoices.length === 0 && (
            <Card className="text-center py-12">
              <CardContent>
                <Building className="h-12 w-12 mx-auto text-secondary-400 mb-4" />
                <h3 className="text-lg font-medium text-secondary-900 mb-2">No SDP invoices yet</h3>
                <p className="text-secondary-600">
                  SDP Global Pay invoices for employment services will appear here.
                </p>
              </CardContent>
            </Card>
          )}
        </>
      )}
      <DataPagination
        page={sdpPagination.page}
        totalPages={sdpPagination.totalPages}
        totalItems={sdpPagination.totalItems}
        pageSize={INVOICES_PAGE_SIZE}
        onPageChange={sdpPagination.setPage}
        label="invoices"
      />
    </TabsContent>
  );
}
