import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import type { AdminPageState } from "@/features/settings/hooks/useAdminPage";

/** Preview of an email template. */
export function EmailPreviewDialog({ page }: { page: AdminPageState }) {
  const { isEmailPreviewOpen, setIsEmailPreviewOpen, previewEmailHtml } = page;

  return (
    <Dialog open={isEmailPreviewOpen} onOpenChange={setIsEmailPreviewOpen}>
      <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Email Preview</DialogTitle>
          <DialogDescription>
            This is how the email will appear to recipients
          </DialogDescription>
        </DialogHeader>
    
        <div className="border rounded-lg overflow-hidden">
          {/* Sandboxed: template HTML never runs in, or styles, the app's own page. */}
          <iframe
            title="Email preview"
            sandbox=""
            srcDoc={previewEmailHtml}
            className="w-full h-[60vh] bg-gray-50"
          />
        </div>
    
        <div className="flex justify-end">
          <Button onClick={() => setIsEmailPreviewOpen(false)}>
            Close Preview
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
