import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Mail, Users, Building2, CreditCard, FileText, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogTrigger,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { DirectorFormView } from "@/features/countries/components/country-management/DirectorFormView";
import { DocumentFormView } from "@/features/countries/components/country-management/DocumentFormView";
import { ShareholderFormView } from "@/features/countries/components/country-management/ShareholderFormView";
import { TaxAdvisorFormView } from "@/features/countries/components/country-management/TaxAdvisorFormView";
import { useToast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/queryClient";
import type { Country } from "@shared/schema";

// Entity Management View Component
export const EntityManagementView = ({ countryId, selectedCountry }: { countryId: string; selectedCountry: Country | null }) => {
  const [showEmailDialog, setShowEmailDialog] = useState(false);
  const [emailForm, setEmailForm] = useState({ recipientEmail: '', recipientName: '', message: '' });
  const [isEmailLoading, setIsEmailLoading] = useState(false);
  const { toast } = useToast();
  
  // Modal states for entity management
  const [showShareholderModal, setShowShareholderModal] = useState(false);
  const [showDirectorModal, setShowDirectorModal] = useState(false);
  const [showTaxAdvisorModal, setShowTaxAdvisorModal] = useState(false);
  const [showDocumentModal, setShowDocumentModal] = useState(false);

  // Fetch entity data for the country
  const { data: countryEntities, isLoading: entitiesLoading } = useQuery({
    queryKey: ['/api/admin/countries', countryId, 'entities'],
    enabled: !!countryId
  });

  // Fetch parties data
  const { data: parties, isLoading: partiesLoading } = useQuery({
    queryKey: ['/api/admin/countries', countryId, 'parties'],
    enabled: !!countryId
  });

  // Fetch documents data  
  const { data: documents, isLoading: documentsLoading } = useQuery({
    queryKey: ['/api/admin/countries', countryId, 'documents'],
    enabled: !!countryId
  });

  const handleSendEntityInfo = async () => {
    if (!emailForm.recipientEmail || !emailForm.recipientName) {
      toast({
        title: "Missing Information",
        description: "Please provide recipient email and name",
        variant: "destructive",
      });
      return;
    }

    setIsEmailLoading(true);
    try {
      await apiRequest('POST', `/api/countries/${countryId}/send-entity-info`, emailForm);
      toast({
        title: "Email Sent Successfully",
        description: `Entity information sent to ${emailForm.recipientEmail}`,
      });
      setShowEmailDialog(false);
      setEmailForm({ recipientEmail: '', recipientName: '', message: '' });
    } catch (error) {
      toast({
        title: "Failed to Send Email",
        description: "Please try again later",
        variant: "destructive",
      });
    } finally {
      setIsEmailLoading(false);
    }
  };

  const shareholders = Array.isArray(parties) ? parties.filter((p: any) => p.type === 'shareholder') : [];
  const directors = Array.isArray(parties) ? parties.filter((p: any) => p.type === 'director') : [];
  const taxAdvisors = Array.isArray(parties) ? parties.filter((p: any) => p.type === 'tax_advisor') : [];

  return (
    <div className="space-y-6">
      {/* Entity Notes Section */}
      <div>
        <Label className="text-sm font-medium text-gray-500">Entity Notes</Label>
        <div className="mt-1 p-3 bg-gray-50 border border-gray-200 rounded-md min-h-[60px]">
          {selectedCountry?.entityNotes || (
            <span className="text-gray-400 italic">No entity notes recorded</span>
          )}
        </div>
      </div>

      {/* Entity Information Header with Email Button */}
      <div className="flex justify-between items-center">
        <h3 className="text-lg font-semibold text-gray-900">Entity Information</h3>
        <Dialog open={showEmailDialog} onOpenChange={setShowEmailDialog}>
          <DialogTrigger asChild>
            <Button variant="outline" size="sm" data-testid="button-send-entity-info">
              <Mail className="w-4 h-4 mr-2" />
              Email Entity Info
            </Button>
          </DialogTrigger>
          <DialogContent className="max-w-md">
            <DialogHeader>
              <DialogTitle>Send Entity Information</DialogTitle>
              <DialogDescription>
                Send a summary of entity information for {selectedCountry?.name}
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4">
              <div>
                <Label htmlFor="recipientEmail">Recipient Email</Label>
                <Input
                  id="recipientEmail"
                  type="email"
                  value={emailForm.recipientEmail}
                  onChange={(e) => setEmailForm({...emailForm, recipientEmail: e.target.value})}
                  placeholder="recipient@example.com"
                  data-testid="input-recipient-email"
                />
              </div>
              <div>
                <Label htmlFor="recipientName">Recipient Name</Label>
                <Input
                  id="recipientName"
                  value={emailForm.recipientName}
                  onChange={(e) => setEmailForm({...emailForm, recipientName: e.target.value})}
                  placeholder="Recipient Name"
                  data-testid="input-recipient-name"
                />
              </div>
              <div>
                <Label htmlFor="message">Additional Message (Optional)</Label>
                <Textarea
                  id="message"
                  value={emailForm.message}
                  onChange={(e) => setEmailForm({...emailForm, message: e.target.value})}
                  placeholder="Additional message..."
                  data-testid="textarea-email-message"
                />
              </div>
              <div className="flex justify-end gap-2">
                <Button variant="outline" onClick={() => setShowEmailDialog(false)}>
                  Cancel
                </Button>
                <Button onClick={handleSendEntityInfo} disabled={isEmailLoading} data-testid="button-confirm-send-email">
                  {isEmailLoading ? "Sending..." : "Send Email"}
                </Button>
              </div>
            </div>
          </DialogContent>
        </Dialog>
      </div>

      {entitiesLoading || partiesLoading || documentsLoading ? (
        <div className="flex items-center justify-center py-8">
          <div className="text-center">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600 mx-auto"></div>
            <p className="mt-2 text-gray-600">Loading entity data...</p>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Shareholders */}
          <div className="bg-white border border-gray-200 rounded-lg p-4">
            <div className="flex items-center gap-2 mb-4">
              <Users className="h-5 w-5 text-blue-600" />
              <h4 className="font-semibold text-gray-900">Shareholders ({shareholders.length})</h4>
            </div>
            {shareholders.length > 0 ? (
              <div className="space-y-3">
                {shareholders.map((shareholder: any) => (
                  <div key={shareholder.id} className="border-b border-gray-100 pb-3 last:border-b-0">
                    <div className="font-medium text-sm">{shareholder.name}</div>
                    <div className="text-xs text-gray-600">{shareholder.email || 'No email'}</div>
                    {shareholder.equity && (
                      <div className="text-xs text-blue-600 font-medium">{shareholder.equity}% equity</div>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-sm text-gray-500 italic">No shareholders recorded</p>
            )}
          </div>

          {/* Directors */}
          <div className="bg-white border border-gray-200 rounded-lg p-4">
            <div className="flex items-center gap-2 mb-4">
              <Building2 className="h-5 w-5 text-green-600" />
              <h4 className="font-semibold text-gray-900">Directors ({directors.length})</h4>
            </div>
            {directors.length > 0 ? (
              <div className="space-y-3">
                {directors.map((director: any) => (
                  <div key={director.id} className="border-b border-gray-100 pb-3 last:border-b-0">
                    <div className="font-medium text-sm">{director.name}</div>
                    <div className="text-xs text-gray-600">{director.email || 'No email'}</div>
                    {director.role && (
                      <div className="text-xs text-green-600 font-medium">{director.role}</div>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-sm text-gray-500 italic">No directors recorded</p>
            )}
          </div>

          {/* Tax Advisors */}
          <div className="bg-white border border-gray-200 rounded-lg p-4">
            <div className="flex items-center gap-2 mb-4">
              <CreditCard className="h-5 w-5 text-orange-600" />
              <h4 className="font-semibold text-gray-900">Tax Advisors ({taxAdvisors.length})</h4>
            </div>
            {taxAdvisors.length > 0 ? (
              <div className="space-y-3">
                {taxAdvisors.map((advisor: any) => (
                  <div key={advisor.id} className="border-b border-gray-100 pb-3 last:border-b-0">
                    <div className="font-medium text-sm">{advisor.name}</div>
                    <div className="text-xs text-gray-600">{advisor.email || 'No email'}</div>
                    {advisor.specialization && (
                      <div className="text-xs text-orange-600 font-medium">{advisor.specialization}</div>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-sm text-gray-500 italic">No tax advisors recorded</p>
            )}
          </div>
        </div>
      )}

      {/* Documents Section */}
      <div className="bg-white border border-gray-200 rounded-lg p-4">
        <div className="flex items-center gap-2 mb-4">
          <FileText className="h-5 w-5 text-purple-600" />
          <h4 className="font-semibold text-gray-900">Documents ({Array.isArray(documents) ? documents.length : 0})</h4>
        </div>
        {Array.isArray(documents) && documents.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {documents.map((doc: any) => (
              <div key={doc.id} className="flex items-center gap-3 p-3 bg-gray-50 rounded border">
                <FileText className="h-4 w-4 text-purple-600" />
                <div className="flex-1 min-w-0">
                  <div className="font-medium text-sm truncate">{doc.title}</div>
                  <div className="text-xs text-gray-600">{doc.category}</div>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-sm text-gray-500 italic">No documents uploaded</p>
        )}
      </div>

      {/* Quick Actions */}
      <div className="border-t border-gray-200 pt-4">
        <div className="text-sm text-gray-500 mb-3">Entity Management Actions</div>
        <div className="flex flex-wrap gap-2">
          <Button 
            variant="outline" 
            size="sm" 
            onClick={() => setShowShareholderModal(true)}
            data-testid="button-add-shareholder"
          >
            <Plus className="w-4 h-4 mr-1" />
            Add Shareholder
          </Button>
          <Button 
            variant="outline" 
            size="sm" 
            onClick={() => setShowDirectorModal(true)}
            data-testid="button-add-director"
          >
            <Plus className="w-4 h-4 mr-1" />
            Add Director
          </Button>
          <Button 
            variant="outline" 
            size="sm" 
            onClick={() => setShowTaxAdvisorModal(true)}
            data-testid="button-add-tax-advisor"
          >
            <Plus className="w-4 h-4 mr-1" />
            Add Tax Advisor
          </Button>
          <Button 
            variant="outline" 
            size="sm" 
            onClick={() => setShowDocumentModal(true)}
            data-testid="button-upload-document"
          >
            <Plus className="w-4 h-4 mr-1" />
            Upload Document
          </Button>
        </div>
      </div>
      
      {/* Modal Dialogs for Entity Management in View Mode */}
      
      {/* Add Shareholder Modal */}
      <Dialog open={showShareholderModal} onOpenChange={setShowShareholderModal}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Add Shareholder</DialogTitle>
            <DialogDescription>
              Add a new shareholder to {(countryEntities as any)?.name || 'this country'}'s entity structure
            </DialogDescription>
          </DialogHeader>
          <ShareholderFormView 
            countryId={countryId}
            onSuccess={() => setShowShareholderModal(false)}
            onCancel={() => setShowShareholderModal(false)}
          />
        </DialogContent>
      </Dialog>

      {/* Add Director Modal */}
      <Dialog open={showDirectorModal} onOpenChange={setShowDirectorModal}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Add Director</DialogTitle>
            <DialogDescription>
              Add a new director to {(countryEntities as any)?.name || 'this country'}'s entity structure
            </DialogDescription>
          </DialogHeader>
          <DirectorFormView 
            countryId={countryId}
            onSuccess={() => setShowDirectorModal(false)}
            onCancel={() => setShowDirectorModal(false)}
          />
        </DialogContent>
      </Dialog>

      {/* Add Tax Advisor Modal */}
      <Dialog open={showTaxAdvisorModal} onOpenChange={setShowTaxAdvisorModal}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Add Tax Advisor</DialogTitle>
            <DialogDescription>
              Add a new tax advisor to {(countryEntities as any)?.name || 'this country'}'s entity structure
            </DialogDescription>
          </DialogHeader>
          <TaxAdvisorFormView 
            countryId={countryId}
            onSuccess={() => setShowTaxAdvisorModal(false)}
            onCancel={() => setShowTaxAdvisorModal(false)}
          />
        </DialogContent>
      </Dialog>

      {/* Add Document Modal */}
      <Dialog open={showDocumentModal} onOpenChange={setShowDocumentModal}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Upload Document</DialogTitle>
            <DialogDescription>
              Upload a compliance document for {(countryEntities as any)?.name || 'this country'}
            </DialogDescription>
          </DialogHeader>
          <DocumentFormView 
            countryId={countryId}
            onSuccess={() => setShowDocumentModal(false)}
            onCancel={() => setShowDocumentModal(false)}
          />
        </DialogContent>
      </Dialog>
    </div>
  );
};
