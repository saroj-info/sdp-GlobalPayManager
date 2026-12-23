import { FileText, Edit, Eye, Building2, Upload } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "@/components/ui/select";
import { TabsContent } from "@/components/ui/tabs";
import { getEmailTemplatePreview } from "@/features/settings/lib/emailTemplatePreview";
import type { AdminPageState } from "@/features/settings/hooks/useAdminPage";

/** Tab: email templates. */
export function EmailTemplatesTab({ page }: { page: AdminPageState }) {
  const {
    isLoadingEmailDefinitions, emailDefinitions, setEditingEmailTemplate,
    setIsEmailTemplateDialogOpen, setPreviewEmailHtml, setIsEmailPreviewOpen, toast,
  } = page;

  return (
    <TabsContent value="email-templates" className="space-y-6">
      {/* Email Templates Header */}
      <div className="flex justify-between items-center">
        <div>
          <h2 className="text-2xl font-semibold">Email Template Management</h2>
          <p className="text-muted-foreground">
            Manage email templates for automated communications across the platform
          </p>
        </div>
      </div>

      {/* Email Template Definitions */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <FileText className="h-5 w-5" />
            Email Template Definitions
          </CardTitle>
          <CardDescription>
            All 12 email types used across the SDP Global Pay platform
          </CardDescription>
        </CardHeader>
        <CardContent>
          {isLoadingEmailDefinitions ? (
            <div className="animate-pulse space-y-4">
              <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                {[...Array(12)].map((_, i) => (
                  <div key={i} className="h-32 bg-gray-200 rounded"></div>
                ))}
              </div>
            </div>
          ) : (emailDefinitions?.length ?? 0) > 0 ? (
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {emailDefinitions!.map((definition: any) => (
                <Card key={definition.key} className="hover:shadow-md transition-shadow">
                  <CardHeader className="pb-3">
                    <CardTitle className="text-base leading-tight">
                      {definition.name}
                    </CardTitle>
                    <Badge variant="outline" className="text-xs w-fit">
                      {definition.key}
                    </Badge>
                  </CardHeader>
                  <CardContent className="space-y-2">
                    <p className="text-sm text-muted-foreground">
                      {definition.description}
                    </p>
                    <div className="text-xs text-muted-foreground">
                      <strong>Screen:</strong> {definition.triggeredFromScreen}
                    </div>
                    <div className="text-xs text-muted-foreground">
                      <strong>Category:</strong> {definition.category}
                    </div>
                    {definition.allowedVariables && definition.allowedVariables.length > 0 && (
                      <div className="text-xs text-muted-foreground">
                        <strong>Variables:</strong> {definition.allowedVariables.join(', ')}
                      </div>
                    )}
                    <div className="flex gap-2 pt-2">
                      <Button 
                        variant="outline" 
                        size="sm" 
                        className="flex-1"
                        onClick={() => {
                          setEditingEmailTemplate(definition);
                          setIsEmailTemplateDialogOpen(true);
                        }}
                      >
                        <Edit className="mr-1 h-3 w-3" />
                        Edit Template
                      </Button>
                      <Button 
                        variant="outline" 
                        size="sm"
                        onClick={() => {
                          const sampleHtml = getEmailTemplatePreview(definition.key);
                          setPreviewEmailHtml(sampleHtml);
                          setIsEmailPreviewOpen(true);
                        }}
                      >
                        <Eye className="h-3 w-3" />
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          ) : (
            <div className="text-center py-8">
              <p className="text-muted-foreground">No email template definitions found. Please run the seeding script.</p>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Email Settings */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Building2 className="h-5 w-5" />
            Global Email Settings
          </CardTitle>
          <CardDescription>
            Configure global email behavior and defaults
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <Label htmlFor="default-from-name">Default From Name</Label>
              <Input id="default-from-name" defaultValue="SDP Global Pay" disabled />
            </div>
            <div>
              <Label htmlFor="default-from-email">Default From Email</Label>
              <Input id="default-from-email" defaultValue="onboard@sdpglobalpay.com" disabled />
            </div>
            <div>
              <Label htmlFor="reply-to-email">Reply-To Email</Label>
              <Input id="reply-to-email" defaultValue="support@sdpglobalpay.com" disabled />
            </div>
            <div>
              <Label htmlFor="support-email">Support Email</Label>
              <Input id="support-email" defaultValue="support@sdpglobalpay.com" disabled />
            </div>
          </div>
          <div className="flex justify-end">
            <Button onClick={() => toast({ title: "Settings Saved", description: "Email settings have been updated successfully." })}>Update Settings</Button>
          </div>
        </CardContent>
      </Card>

      {/* Template Testing */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Upload className="h-5 w-5" />
            Template Testing & Preview
          </CardTitle>
          <CardDescription>
            Test email templates with sample data and send test emails
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <Label htmlFor="test-template">Template Type</Label>
              <Select>
                <SelectTrigger>
                  <SelectValue placeholder="Select template to test" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="welcome_after_signup">Welcome Email</SelectItem>
                  <SelectItem value="email_verification">Email Verification</SelectItem>
                  <SelectItem value="invoice_approved">Invoice Approved</SelectItem>
                  <SelectItem value="contract_ready">Contract Ready</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label htmlFor="test-email">Test Email Address</Label>
              <Input id="test-email" type="email" placeholder="your@email.com" />
            </div>
            <div className="flex items-end">
              <Button className="w-full">Send Test Email</Button>
            </div>
          </div>
      
          <div className="border rounded-lg p-4 bg-muted/50">
            <h4 className="font-medium mb-2">Preview Area</h4>
            <p className="text-sm text-muted-foreground">
              Select a template above to see a live preview with sample data
            </p>
          </div>
        </CardContent>
      </Card>
    </TabsContent>
  );
}
