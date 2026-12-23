import { Globe, Phone, Mail, Clock, FileText } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import {
  EntityManagementView,
} from "@/features/countries/components/country-management/EntityManagementView";
import type { CountryManagementState } from "@/features/countries/hooks/useCountryManagement";

/** One country: details, contacts, operations and entities. */
export function CountryDetailsDialog({ page }: { page: CountryManagementState }) {
  const { viewDialogOpen, setViewDialogOpen, selectedCountry } = page;

  return (
    <Dialog open={viewDialogOpen} onOpenChange={setViewDialogOpen}>
      <DialogContent className="max-w-4xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Globe className="h-5 w-5" />
            {selectedCountry?.name} ({selectedCountry?.code})
          </DialogTitle>
          <DialogDescription>
            Complete country and SDP entity information
          </DialogDescription>
        </DialogHeader>
    
        {selectedCountry && (
          <div className="space-y-6">
              <Tabs defaultValue="basic" className="w-full">
                <TabsList className="grid w-full grid-cols-5 sticky top-0 bg-background z-10">
                  <TabsTrigger value="basic">Basic Info</TabsTrigger>
                  <TabsTrigger value="company">Company</TabsTrigger>
                  <TabsTrigger value="contact">Contact</TabsTrigger>
                  <TabsTrigger value="operational">Operational</TabsTrigger>
                  <TabsTrigger value="entities">Entity & Compliance</TabsTrigger>
                </TabsList>
            
                <div className="max-h-[70vh] overflow-y-auto">
            
                <TabsContent value="basic" className="space-y-4">
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <Label className="text-sm font-medium text-gray-500">Country ID</Label>
                      <p className="mt-1">{selectedCountry.id}</p>
                    </div>
                    <div>
                      <Label className="text-sm font-medium text-gray-500">Country Name</Label>
                      <p className="mt-1">{selectedCountry.name}</p>
                    </div>
                    <div>
                      <Label className="text-sm font-medium text-gray-500">Country Code</Label>
                      <p className="mt-1">{selectedCountry.code}</p>
                    </div>
                    <div>
                      <Label className="text-sm font-medium text-gray-500">Currency</Label>
                      <p className="mt-1">
                        <Badge variant="outline">{selectedCountry.currency}</Badge>
                      </p>
                    </div>
                    <div>
                      <Label className="text-sm font-medium text-gray-500">Status</Label>
                      <p className="mt-1">
                        <Badge variant={selectedCountry.isActive ? "default" : "secondary"}>
                          {selectedCountry.isActive ? "Active" : "Inactive"}
                        </Badge>
                      </p>
                    </div>
                  </div>
                </TabsContent>
            
                <TabsContent value="company" className="space-y-4">
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <Label className="text-sm font-medium text-gray-500">Company Name</Label>
                      <p className="mt-1">{selectedCountry.companyName || "—"}</p>
                    </div>
                    <div>
                      <Label className="text-sm font-medium text-gray-500">Registration Number</Label>
                      <p className="mt-1">{selectedCountry.companyRegistrationNumber || "—"}</p>
                    </div>
                    <div>
                      <Label className="text-sm font-medium text-gray-500">Legal Entity Type</Label>
                      <p className="mt-1">{selectedCountry.legalEntityType?.replace('_', ' ').replace(/\b\w/g, (l: string) => l.toUpperCase()) || "—"}</p>
                    </div>
                    <div>
                      <Label className="text-sm font-medium text-gray-500">Tax ID Number</Label>
                      <p className="mt-1">{selectedCountry.taxIdentificationNumber || "—"}</p>
                    </div>
                  </div>
              
                  <Separator />
              
                  <div>
                    <Label className="text-sm font-medium text-gray-500">Address</Label>
                    <div className="mt-1 space-y-1">
                      {selectedCountry.streetAddress && <p>{selectedCountry.streetAddress}</p>}
                      <p>
                        {[selectedCountry.city, selectedCountry.stateProvince, selectedCountry.postalCode]
                          .filter(Boolean).join(', ')}
                      </p>
                      {selectedCountry.country && <p>{selectedCountry.country}</p>}
                    </div>
                  </div>
              
                  <Separator />
              
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <Label className="text-sm font-medium text-gray-500">Bank Name</Label>
                      <p className="mt-1">{selectedCountry.bankName || "—"}</p>
                    </div>
                    <div>
                      <Label className="text-sm font-medium text-gray-500">Bank Account Number</Label>
                      <p className="mt-1">{selectedCountry.bankAccountNumber || "—"}</p>
                    </div>
                    <div>
                      <Label className="text-sm font-medium text-gray-500">SWIFT/BIC Code</Label>
                      <p className="mt-1">{selectedCountry.swiftBicCode || "—"}</p>
                    </div>
                    <div>
                      <Label className="text-sm font-medium text-gray-500">IBAN</Label>
                      <p className="mt-1">{selectedCountry.iban || "—"}</p>
                    </div>
                  </div>
                </TabsContent>
            
                <TabsContent value="contact" className="space-y-4">
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <Label className="text-sm font-medium text-gray-500">Phone Number</Label>
                      <p className="mt-1 flex items-center gap-2">
                        {selectedCountry.phoneNumber ? (
                          <>
                            <Phone className="h-4 w-4" />
                            {selectedCountry.phoneNumber}
                          </>
                        ) : "—"}
                      </p>
                    </div>
                    <div>
                      <Label className="text-sm font-medium text-gray-500">Email</Label>
                      <p className="mt-1 flex items-center gap-2">
                        {selectedCountry.email ? (
                          <>
                            <Mail className="h-4 w-4" />
                            {selectedCountry.email}
                          </>
                        ) : "—"}
                      </p>
                    </div>
                  </div>
                  <div>
                    <Label className="text-sm font-medium text-gray-500">Website</Label>
                    <p className="mt-1">{selectedCountry.website || "—"}</p>
                  </div>
                </TabsContent>
            
                <TabsContent value="operational" className="space-y-4">
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <Label className="text-sm font-medium text-gray-500">Timezone</Label>
                      <p className="mt-1 flex items-center gap-2">
                        {selectedCountry.timezone ? (
                          <>
                            <Clock className="h-4 w-4" />
                            {selectedCountry.timezone}
                          </>
                        ) : "—"}
                      </p>
                    </div>
                    <div>
                      <Label className="text-sm font-medium text-gray-500">Business Hours</Label>
                      <p className="mt-1">{selectedCountry.businessHours || "—"}</p>
                    </div>
                  </div>
                  <div>
                    <Label className="text-sm font-medium text-gray-500">Invoice Format</Label>
                    <p className="mt-1 flex items-center gap-2">
                      {selectedCountry.invoiceFormat ? (
                        <>
                          <FileText className="h-4 w-4" />
                          {selectedCountry.invoiceFormat}
                        </>
                      ) : "—"}
                    </p>
                  </div>
                </TabsContent>
            
                <TabsContent value="entities" className="space-y-4">
                  <EntityManagementView countryId={selectedCountry.id} selectedCountry={selectedCountry} />
                </TabsContent>
            
                </div>
              </Tabs>
            </div>
          )}
        </DialogContent>
      </Dialog>
  );
}
