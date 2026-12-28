import { LayoutGrid, List, Clock, CheckCircle, XCircle, CreditCard, FileText, Plus } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { DataPagination } from "@/components/ui/data-pagination";
import { Loader } from "@/components/ui/loader";
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "@/components/ui/select";
import { Table, TableHeader, TableRow, TableHead, TableBody, TableCell } from "@/components/ui/table";
import { TabsContent } from "@/components/ui/tabs";
import { InvoiceParties } from "@/features/invoices/components/invoices-page/InvoiceParties";
import { statusIcons } from "@/features/invoices/components/invoices-page/statusIcons";
import { statusColors } from "@/features/invoices/lib/invoicesPage";
import type { InvoicesPageState } from "@/features/invoices/hooks/useInvoicesPage";
import { LoadError } from "@/components/shared/LoadError";
import { isLoadFailure } from "@/lib/apiError";

export function ContractorInvoicesTab({ page }: { page: InvoicesPageState }) {
  const {
    contractorViewMode, setContractorViewMode, contractorSortBy, setContractorSortBy, isLoading,
    contractorPagination, user, formatDate, formatCurrency, canUpdateStatus, handleStatusUpdate,
    updateStatusMutation, sortedContractorInvoices, canCreateInvoices, setShowCreateModal,
    INVOICES_PAGE_SIZE, invoicesError, refetchInvoices,
  } = page;

  return (
    <TabsContent value="contractor" className="mt-6">
      <div className="rounded-md border border-blue-200 bg-blue-50/60 px-3 py-2 mb-4 text-sm text-blue-900">
        <span className="font-medium">Bills from your contractors.</span>{' '}
        Each invoice is raised by the contractor and is payable by your business.
      </div>
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-4">
        <div className="text-sm text-gray-600">
          Invoices from your contractors for services rendered
        </div>
    
        <div className="flex items-center gap-4">
          {/* View Toggle */}
          <div className="flex items-center border rounded-lg p-1">
            <Button
              variant={contractorViewMode === 'card' ? 'default' : 'ghost'}
              size="sm"
              onClick={() => setContractorViewMode('card')}
              className="h-8"
              data-testid="button-view-card-contractor"
            >
              <LayoutGrid className="h-4 w-4" />
            </Button>
            <Button
              variant={contractorViewMode === 'list' ? 'default' : 'ghost'}
              size="sm"
              onClick={() => setContractorViewMode('list')}
              className="h-8"
              data-testid="button-view-list-contractor"
            >
              <List className="h-4 w-4" />
            </Button>
          </div>

          {/* Sort Dropdown */}
          <Select value={contractorSortBy} onValueChange={(value: any) => setContractorSortBy(value)}>
            <SelectTrigger className="w-[180px]" data-testid="select-sort-by-contractor">
              <SelectValue placeholder="Sort by" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="date">Date Created</SelectItem>
              <SelectItem value="invoice_number">Invoice Number</SelectItem>
              <SelectItem value="contractor">Contractor Name</SelectItem>
              <SelectItem value="amount">Amount</SelectItem>
              <SelectItem value="status">Status</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>
  
      {/* Available Timesheets for Invoice Creation — hidden, kept for future use
      {canCreateInvoices && timesheets.length > 0 && (
        <Card className="mb-6">
          <CardHeader>
            <CardTitle>Create Invoice from Timesheet</CardTitle>
            <CardDescription>
              Convert approved timesheets into invoices
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {timesheets
                .filter((ts: any) => ts.status === 'approved' && !invoices.some(inv => inv.timesheetId === ts.id))
                .map((timesheet: any) => (
                  <div key={timesheet.id} className="border rounded-lg p-4">
                    <div className="flex items-center justify-between mb-2">
                      <div className="text-sm font-medium">
                        {formatDate(timesheet.periodStart)} - {formatDate(timesheet.periodEnd)}
                      </div>
                      <Badge className="bg-green-100 text-green-800">
                        {timesheet.totalHours}h
                      </Badge>
                    </div>
                    <Button
                      size="sm"
                      onClick={() => handleCreateFromTimesheet(timesheet.id)}
                      disabled={createFromTimesheetMutation.isPending}
                      className="w-full"
                    >
                      Create Invoice
                    </Button>
                  </div>
                ))}
            </div>
            {timesheets.filter((ts: any) => ts.status === 'approved' && !invoices.some(inv => inv.timesheetId === ts.id)).length === 0 && (
              <p className="text-secondary-600 text-sm">No approved timesheets available for invoice creation.</p>
            )}
          </CardContent>
        </Card>
      )}
      */}

      {/* Contractor Invoices Grid or List */}
      {isLoading ? (
        <Loader fullPage label="Loading contractor invoices" />
      ) : isLoadFailure(invoicesError) ? (
        <LoadError error={invoicesError} fallback="Could not load contractor invoices." onRetry={() => refetchInvoices()} />
      ) : (
        <>
          {contractorViewMode === 'list' ? (
            /* List View */
            <div className="rounded-md border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Invoice Number</TableHead>
                    <TableHead>Contractor</TableHead>
                    <TableHead>Period</TableHead>
                    <TableHead>Due Date</TableHead>
                    <TableHead>Amount</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {contractorPagination.pageItems.map((invoice: any) => {
                    const StatusIcon = statusIcons[invoice.status as keyof typeof statusIcons];
                    return (
                      <TableRow key={invoice.id} data-testid={`row-contractor-invoice-${invoice.id}`}>
                        <TableCell>
                          <div className="font-medium" data-testid={`text-invoice-number-${invoice.id}`}>
                            {invoice.invoiceNumber}
                          </div>
                          {invoice.timesheetId && (
                            <div className="text-xs text-gray-500 flex items-center gap-1 mt-1">
                              <Clock className="h-3 w-3" />
                              From Timesheet
                            </div>
                          )}
                        </TableCell>
                        <TableCell>
                          <div className="font-medium">
                            {user?.userType === 'worker' 
                              ? invoice.business.name 
                              : `${invoice.contractor.firstName} ${invoice.contractor.lastName}`}
                          </div>
                          {invoice.hoursWorked && (
                            <div className="text-xs text-gray-500">
                              {parseFloat(invoice.hoursWorked).toFixed(1)}h worked
                            </div>
                          )}
                        </TableCell>
                        <TableCell>
                          <div className="text-sm">
                            {formatDate(invoice.periodStart)} - {formatDate(invoice.periodEnd)}
                          </div>
                        </TableCell>
                        <TableCell>{formatDate(invoice.dueDate)}</TableCell>
                        <TableCell>
                          <div className="font-medium">
                            {formatCurrency(invoice.totalAmount, invoice.currency)}
                          </div>
                        </TableCell>
                        <TableCell>
                          <Badge className={statusColors[invoice.status as keyof typeof statusColors]}>
                            <StatusIcon className="h-3 w-3 mr-1" />
                            {invoice.status.replace('_', ' ')}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-right">
                          {canUpdateStatus && (invoice.status === 'submitted' || invoice.status === 'draft') && (
                            <div className="flex gap-2 justify-end">
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => handleStatusUpdate(invoice.id, 'approved')}
                                disabled={updateStatusMutation.isPending}
                                className="text-green-600 border-green-200 hover:bg-green-50"
                              >
                                <CheckCircle className="h-3 w-3 mr-1" />
                                Approve
                              </Button>
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => handleStatusUpdate(invoice.id, 'rejected')}
                                disabled={updateStatusMutation.isPending}
                                className="text-red-600 border-red-200 hover:bg-red-50"
                              >
                                <XCircle className="h-3 w-3 mr-1" />
                                Reject
                              </Button>
                            </div>
                          )}
                          {canUpdateStatus && invoice.status === 'approved' && (
                            <Button
                              size="sm"
                              onClick={() => handleStatusUpdate(invoice.id, 'paid')}
                              disabled={updateStatusMutation.isPending}
                              className="bg-green-600 hover:bg-green-700"
                            >
                              <CreditCard className="h-3 w-3 mr-1" />
                              Mark Paid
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
              {contractorPagination.pageItems.map((invoice: any) => {
                const StatusIcon = statusIcons[invoice.status as keyof typeof statusIcons];
            
                return (
                  <Card key={invoice.id} className="hover:shadow-md transition-shadow" data-testid={`contractor-invoice-${invoice.id}`}>
                    <CardHeader className="pb-3">
                      <div className="flex items-center justify-between">
                        <CardTitle className="text-lg">{invoice.invoiceNumber}</CardTitle>
                        <Badge className={statusColors[invoice.status as keyof typeof statusColors]}>
                          <StatusIcon className="h-3 w-3 mr-1" />
                          {invoice.status.replace('_', ' ')}
                        </Badge>
                      </div>
                    </CardHeader>

                    <CardContent className="space-y-4">
                      <InvoiceParties invoice={invoice} source="contractor" />

                      {/* Contractor contact / country — useful for SDP and business owners */}
                      {(invoice.contractor?.email || invoice.contractor?.country?.name) && user?.userType !== 'worker' && (
                        <div className="rounded-md border border-secondary-200 bg-white px-2.5 py-1.5 text-[11px] text-secondary-700 space-y-0.5">
                          {invoice.contractor.email && (
                            <div className="flex justify-between gap-2">
                              <span className="text-secondary-500">Email</span>
                              <span className="font-medium truncate max-w-[60%]" title={invoice.contractor.email}>{invoice.contractor.email}</span>
                            </div>
                          )}
                          {invoice.contractor.country?.name && (
                            <div className="flex justify-between gap-2">
                              <span className="text-secondary-500">Country</span>
                              <span className="font-medium">{invoice.contractor.country.name}</span>
                            </div>
                          )}
                        </div>
                      )}

                      {/* Linked contract & timesheet (if either was set when the invoice was created) */}
                      {((invoice as any).contract || (invoice as any).timesheet) && (
                        <div className="rounded-md border border-secondary-200 bg-secondary-50/40 p-2 text-xs space-y-1">
                          {(invoice as any).contract && (
                            <div className="flex justify-between gap-2">
                              <span className="text-secondary-600">Contract</span>
                              <span className="font-medium text-right truncate max-w-[60%]">
                                {(invoice as any).contract.contractName || (invoice as any).contract.jobTitle || 'Contract'}
                                {(invoice as any).contract.rate ? ` · ${(invoice as any).contract.currency} ${(invoice as any).contract.rate}/${(invoice as any).contract.rateType}` : ''}
                              </span>
                            </div>
                          )}
                          {(invoice as any).timesheet && (
                            <>
                              <div className="flex justify-between gap-2">
                                <span className="text-secondary-600">Timesheet</span>
                                <span className="font-medium text-right">
                                  {formatDate((invoice as any).timesheet.periodStart)} – {formatDate((invoice as any).timesheet.periodEnd)}
                                  {parseFloat((invoice as any).timesheet.totalHours || '0') > 0 ? ` · ${parseFloat((invoice as any).timesheet.totalHours).toFixed(1)}h` : ''}
                                  {parseFloat((invoice as any).timesheet.totalDays || '0') > 0 ? ` · ${parseFloat((invoice as any).timesheet.totalDays).toFixed(1)}d` : ''}
                                </span>
                              </div>
                              {((invoice as any).timesheet.entryCount > 0 || (invoice as any).timesheet.status) && (
                                <div className="flex justify-between gap-2">
                                  <span className="text-secondary-600">Entries / Status</span>
                                  <span className="font-medium text-right capitalize">
                                    {(invoice as any).timesheet.entryCount ? `${(invoice as any).timesheet.entryCount} entr${(invoice as any).timesheet.entryCount === 1 ? 'y' : 'ies'}` : ''}
                                    {(invoice as any).timesheet.entryCount && (invoice as any).timesheet.status ? ' · ' : ''}
                                    {(invoice as any).timesheet.status ? String((invoice as any).timesheet.status).replace(/_/g, ' ') : ''}
                                  </span>
                                </div>
                              )}
                            </>
                          )}
                        </div>
                      )}

                      <div className="space-y-2">
                        <div className="flex justify-between text-sm">
                          <span className="text-secondary-600">Issue Date:</span>
                          <span>{formatDate(invoice.invoiceDate)}</span>
                        </div>

                        <div className="flex justify-between text-sm">
                          <span className="text-secondary-600">Period:</span>
                          <span>{formatDate(invoice.periodStart)} - {formatDate(invoice.periodEnd)}</span>
                        </div>

                        <div className="flex justify-between text-sm">
                          <span className="text-secondary-600">Due Date:</span>
                          <span>{formatDate(invoice.dueDate)}</span>
                        </div>

                        {invoice.hoursWorked && parseFloat(invoice.hoursWorked) > 0 && (
                          <div className="flex justify-between text-sm">
                            <span className="text-secondary-600">Hours:</span>
                            <span>{parseFloat(invoice.hoursWorked).toFixed(1)}h{invoice.hourlyRate ? ` @ ${invoice.currency} ${parseFloat(invoice.hourlyRate).toFixed(2)}/hr` : ''}</span>
                          </div>
                        )}

                        {parseFloat((invoice as any).daysWorked || '0') > 0 && (
                          <div className="flex justify-between text-sm">
                            <span className="text-secondary-600">Days:</span>
                            <span>{parseFloat((invoice as any).daysWorked).toFixed(1)}d{(invoice as any).dayRate ? ` @ ${invoice.currency} ${parseFloat((invoice as any).dayRate).toFixed(2)}/day` : ''}</span>
                          </div>
                        )}

                        <div className="flex justify-between text-sm">
                          <span className="text-secondary-600">Subtotal:</span>
                          <span>{formatCurrency(invoice.subtotal || invoice.totalAmount, invoice.currency)}</span>
                        </div>

                        {parseFloat(invoice.taxAmount || '0') > 0 && (
                          <div className="flex justify-between text-sm">
                            <span className="text-secondary-600">GST / Tax:</span>
                            <span>{formatCurrency(invoice.taxAmount, invoice.currency)}</span>
                          </div>
                        )}

                        <div className="flex justify-between font-medium pt-2 border-t">
                          <span>Total Amount:</span>
                          <span className="text-primary-600">
                            {formatCurrency(invoice.totalAmount, invoice.currency)}
                          </span>
                        </div>
                      </div>

                      {invoice.description && (
                        <div className="text-sm text-secondary-700">
                          <span className="text-xs uppercase tracking-wide text-secondary-500">Description</span>
                          <p className="whitespace-pre-wrap">{invoice.description}</p>
                        </div>
                      )}

                      {invoice.notes && (
                        <div className="text-xs text-secondary-700 rounded-md bg-blue-50/60 border border-blue-100 p-2">
                          <span className="text-[10px] uppercase tracking-wide text-blue-700 font-semibold">Notes</span>
                          <p className="whitespace-pre-wrap mt-0.5">{invoice.notes}</p>
                        </div>
                      )}

                      {/* Activity timeline */}
                      {(invoice.createdAt || invoice.submittedAt || invoice.reviewedAt || invoice.paidAt) && (
                        <div className="rounded-md border border-secondary-200 bg-secondary-50/40 p-2 text-[11px]">
                          <div className="grid grid-cols-2 gap-x-3 gap-y-1">
                            {invoice.createdAt && (
                              <>
                                <span className="text-secondary-500">Created</span>
                                <span className="font-medium">{formatDate(invoice.createdAt)}</span>
                              </>
                            )}
                            {invoice.submittedAt && (
                              <>
                                <span className="text-secondary-500">Submitted</span>
                                <span className="font-medium">{formatDate(invoice.submittedAt)}</span>
                              </>
                            )}
                            {invoice.reviewedAt && (
                              <>
                                <span className="text-secondary-500">{invoice.status === 'rejected' ? 'Rejected' : 'Approved'}</span>
                                <span className="font-medium">{formatDate(invoice.reviewedAt)}</span>
                              </>
                            )}
                            {invoice.paidAt && (
                              <>
                                <span className="text-secondary-500">Paid</span>
                                <span className="font-medium">{formatDate(invoice.paidAt)}</span>
                              </>
                            )}
                          </div>
                        </div>
                      )}

                      {invoice.timesheetId && !((invoice as any).timesheet) && (
                        <Badge variant="outline" className="text-xs">
                          <Clock className="h-3 w-3 mr-1" />
                          From Timesheet
                        </Badge>
                      )}

                      {canUpdateStatus && (invoice.status === 'submitted' || invoice.status === 'draft') && (
                        <div className="flex gap-2 pt-2">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => handleStatusUpdate(invoice.id, 'approved')}
                            disabled={updateStatusMutation.isPending}
                            className="flex-1 text-green-600 border-green-200 hover:bg-green-50"
                          >
                            <CheckCircle className="h-3 w-3 mr-1" />
                            Approve
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => handleStatusUpdate(invoice.id, 'rejected')}
                            disabled={updateStatusMutation.isPending}
                            className="flex-1 text-red-600 border-red-200 hover:bg-red-50"
                          >
                            <XCircle className="h-3 w-3 mr-1" />
                            Reject
                          </Button>
                        </div>
                      )}
                      {canUpdateStatus && invoice.status === 'approved' && (
                        <Button
                          size="sm"
                          onClick={() => handleStatusUpdate(invoice.id, 'paid')}
                          disabled={updateStatusMutation.isPending}
                          className="w-full bg-green-600 hover:bg-green-700"
                        >
                          <CreditCard className="h-3 w-3 mr-1" />
                          Mark as Paid
                        </Button>
                      )}
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}

          {sortedContractorInvoices.length === 0 && (
            <Card className="text-center py-12">
              <CardContent>
                <FileText className="h-12 w-12 mx-auto text-secondary-400 mb-4" />
                <h3 className="text-lg font-medium text-secondary-900 mb-2">No contractor invoices yet</h3>
                <p className="text-secondary-600 mb-4">
                  {canCreateInvoices
                    ? "Create your first invoice to get started with billing."
                    : "No invoices have been submitted yet."
                  }
                </p>
                {canCreateInvoices && (
                  <Button 
                    onClick={() => setShowCreateModal(true)}
                    className="bg-primary-600 hover:bg-primary-700"
                  >
                    <Plus className="h-4 w-4 mr-2" />
                    Create Invoice
                  </Button>
                )}
              </CardContent>
            </Card>
          )}
        </>
      )}
      <DataPagination
        page={contractorPagination.page}
        totalPages={contractorPagination.totalPages}
        totalItems={contractorPagination.totalItems}
        pageSize={INVOICES_PAGE_SIZE}
        onPageChange={contractorPagination.setPage}
        label="invoices"
      />
    </TabsContent>
  );
}
