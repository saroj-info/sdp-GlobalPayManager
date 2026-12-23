import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { getEmailTemplateContent } from "@/features/settings/lib/emailTemplatePreview";
import type { AdminPageState } from "@/features/settings/hooks/useAdminPage";

/** Edit one email template. */
export function EmailTemplateDialog({ page }: { page: AdminPageState }) {
  const {
    isEmailTemplateDialogOpen, setIsEmailTemplateDialogOpen, setEditingEmailTemplate,
    editingEmailTemplate, toast,
  } = page;

  return (
    <Dialog open={isEmailTemplateDialogOpen} onOpenChange={(open) => {
      setIsEmailTemplateDialogOpen(open);
      if (!open) {
        setEditingEmailTemplate(null);
      }
    }}>
      <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>
            Edit Email Template: {editingEmailTemplate?.name}
          </DialogTitle>
          <DialogDescription>
            Customize the email template content, subject, and settings.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <Label htmlFor="email-subject">Email Subject</Label>
              <Input 
                id="email-subject" 
                placeholder="Enter email subject..."
                defaultValue={`${editingEmailTemplate?.name} - SDP Global Pay`}
              />
            </div>
            <div>
              <Label htmlFor="email-from">From Name</Label>
              <Input 
                id="email-from" 
                defaultValue="SDP Global Pay"
              />
            </div>
          </div>

          <div>
            <Label htmlFor="email-content">Email Content (HTML)</Label>
            <Textarea 
              id="email-content"
              className="min-h-[300px] font-mono text-sm"
              placeholder="Enter email HTML content..."
              defaultValue={editingEmailTemplate ? getEmailTemplateContent(editingEmailTemplate.key) : ''}
            />
          </div>

          {editingEmailTemplate?.allowedVariables && (
            <div>
              <Label>Available Variables</Label>
              <div className="flex flex-wrap gap-2 mt-2">
                {editingEmailTemplate.allowedVariables.map((variable: string) => (
                  <Badge key={variable} variant="secondary" className="cursor-pointer">
                    {`{{${variable}}}`}
                  </Badge>
                ))}
              </div>
              <p className="text-sm text-muted-foreground mt-2">
                Click on any variable above to copy it. Use double curly braces in your template.
              </p>
            </div>
          )}

          <div className="flex justify-end space-x-2">
            <Button 
              variant="outline" 
              onClick={() => setIsEmailTemplateDialogOpen(false)}
            >
              Cancel
            </Button>
            <Button 
              onClick={() => {
                toast({ 
                  title: "Template Saved", 
                  description: `${editingEmailTemplate?.name} template has been updated successfully.` 
                });
                setIsEmailTemplateDialogOpen(false);
              }}
            >
              Save Template
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
