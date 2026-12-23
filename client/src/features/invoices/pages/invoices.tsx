import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Plus, FileText, DollarSign, Building, Globe } from "lucide-react";
import { PageLoader } from "@/components/ui/loader";
import { CreateInvoiceModal } from "@/features/invoices/components/create-invoice-modal";
import { SdpInvoicePaymentModal } from "@/features/invoices/components/sdp-invoice-payment-modal";
import { InvoiceDetailsModal } from "@/features/invoices/components/invoice-details-modal";
import { MarginPaymentDetailsModal } from "@/features/invoices/components/margin-payment-details-modal";
import { useInvoicesPage } from "@/features/invoices/hooks/useInvoicesPage";
import { ContractorInvoicesTab } from "@/features/invoices/components/invoices-page/ContractorInvoicesTab";
import { SdpInvoicesTab } from "@/features/invoices/components/invoices-page/SdpInvoicesTab";
import { ClientInvoicesTab } from "@/features/invoices/components/invoices-page/ClientInvoicesTab";
import { MarginPaymentsTab } from "@/features/invoices/components/invoices-page/MarginPaymentsTab";

export default function Invoices() {
  const page = useInvoicesPage();
  const {
    showCreateModal, setShowCreateModal, showPaymentModal, setShowPaymentModal,
    selectedInvoiceForPayment, setSelectedInvoiceForPayment, selectedInvoiceForDetails,
    setSelectedInvoiceForDetails, selectedMarginPayment, setSelectedMarginPayment, activeTab,
    setActiveTab, queryClient, user, isLoading, isHostClientBusiness, clientInvoices,
    marginPayments, formatDate, canCreateInvoices,
  } = page;


  if (isLoading) {
    return <PageLoader label="Loading invoices" />;
  }

  return (
        <div className="p-6">
          {canCreateInvoices && (
            <div className="flex justify-end mb-6">
              <Button 
                onClick={() => setShowCreateModal(true)}
                className="bg-primary-600 hover:bg-primary-700"
              >
                <Plus className="h-4 w-4 mr-2" />
                Create Invoice
              </Button>
            </div>
          )}

          {/* Tabs for business + SDP users to separate contractor (and, for businesses, SDP / Client) invoices */}
          {(user?.userType === 'business_user' || user?.userType === 'sdp_internal') ? (
            <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
              {(() => {
                const cols =
                  user?.userType === 'sdp_internal' ? 'grid-cols-1' :
                  isHostClientBusiness ? 'grid-cols-2' : 'grid-cols-4';
                return (
                  <TabsList className={`grid w-full ${cols}`}>
                    <TabsTrigger value="contractor" className="flex items-center gap-2" data-testid="tab-contractor-invoices">
                      <FileText className="h-4 w-4" />
                      Contractor Invoices
                    </TabsTrigger>
                    {user?.userType === 'business_user' && (
                      <TabsTrigger value="sdp" className="flex items-center gap-2" data-testid="tab-sdp-invoices">
                        <Building className="h-4 w-4" />
                        SDP Global Pay Invoices
                      </TabsTrigger>
                    )}
                    {user?.userType === 'business_user' && !isHostClientBusiness && (
                      <TabsTrigger value="client" className="flex items-center gap-2" data-testid="tab-client-invoices">
                        <Globe className="h-4 w-4" />
                        Client Invoices
                        {clientInvoices.length > 0 && (
                          <span className="ml-1 bg-indigo-100 text-indigo-700 text-xs px-1.5 py-0.5 rounded-full">{clientInvoices.length}</span>
                        )}
                      </TabsTrigger>
                    )}
                    {user?.userType === 'business_user' && !isHostClientBusiness && (
                      <TabsTrigger value="margin" className="flex items-center gap-2" data-testid="tab-margin-payments">
                        <DollarSign className="h-4 w-4" />
                        Margin Payments
                        {marginPayments.length > 0 && (
                          <span className="ml-1 bg-green-100 text-green-700 text-xs px-1.5 py-0.5 rounded-full">{marginPayments.length}</span>
                        )}
                      </TabsTrigger>
                    )}
                  </TabsList>
                );
              })()}
              
              <ContractorInvoicesTab page={page} />

              <SdpInvoicesTab page={page} />

              <ClientInvoicesTab page={page} />

              <MarginPaymentsTab page={page} />
            </Tabs>
          ) : (
            // Non-business users see the original interface
            <>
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
            </>
          )}

          {showCreateModal && (
            <CreateInvoiceModal
              onClose={() => setShowCreateModal(false)}
              onSuccess={() => {
                setShowCreateModal(false);
                queryClient.invalidateQueries({ queryKey: ["/api/invoices"] });
              }}
            />
          )}

          {showPaymentModal && selectedInvoiceForPayment && (
            <SdpInvoicePaymentModal
              invoice={selectedInvoiceForPayment}
              onClose={() => {
                setShowPaymentModal(false);
                setSelectedInvoiceForPayment(null);
              }}
              onSuccess={() => {
                setShowPaymentModal(false);
                setSelectedInvoiceForPayment(null);
                // Invalidate both SDP invoices queries to refresh the data
                queryClient.invalidateQueries({ queryKey: ["/api/business/sdp-invoices"] });
              }}
            />
          )}

          {/* Read-only invoice details — shared modal with the admin /sdp-invoices page.
              Mounted unconditionally; renders nothing when `invoice` is null. */}
          <InvoiceDetailsModal
            invoice={selectedInvoiceForDetails}
            open={!!selectedInvoiceForDetails}
            onOpenChange={(open) => { if (!open) setSelectedInvoiceForDetails(null); }}
          />

          {/* Margin payment details — opened by clicking a card on the Margin Payments tab. */}
          <MarginPaymentDetailsModal
            marginPayment={selectedMarginPayment}
            open={!!selectedMarginPayment}
            onOpenChange={(open) => { if (!open) setSelectedMarginPayment(null); }}
          />
        </div>
  );
}