import { FileText, ExternalLink } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { escapeHtml } from "@shared/escapeHtml";
import type { ContractsPageState } from "@/features/contracts/hooks/useContractsPage";

/** The generated contract text, with print. */
export function ContractDocumentDialog({ page }: { page: ContractsPageState }) {
  const { showContractDocument, setShowContractDocument, selectedContract } = page;

  return (
    <Dialog open={showContractDocument} onOpenChange={setShowContractDocument}>
      <DialogContent className="max-w-4xl max-h-[80vh]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <FileText className="h-5 w-5" />
            Contract Document - {selectedContract?.contractName || selectedContract?.customRoleTitle || selectedContract?.roleTitle?.title || 'Contract'}
          </DialogTitle>
        </DialogHeader>
    
        {selectedContract?.contractDocument ? (
          <div className="space-y-4">
            {/* Contract metadata */}
            <div className="grid grid-cols-2 gap-4 p-3 bg-secondary-50 rounded-lg text-sm">
              <div>
                <span className="text-muted-foreground">Worker: </span>
                <span className="font-medium">
                  {selectedContract.worker?.firstName} {selectedContract.worker?.lastName}
                </span>
              </div>
              <div>
                <span className="text-muted-foreground">Business: </span>
                <span className="font-medium">{selectedContract.business?.name}</span>
              </div>
            </div>

            {/* Contract document content */}
            <div className="border rounded-lg p-6 bg-white max-h-[50vh] overflow-y-auto">
              <div className="whitespace-pre-wrap text-sm leading-relaxed" data-testid="contract-document-content">
                {selectedContract.contractDocument}
              </div>
            </div>

            {/* Action buttons */}
            <div className="flex justify-end gap-3 pt-2">
              <Button 
                variant="outline" 
                onClick={() => {
                  const printWindow = window.open('', '_blank');
                  if (printWindow) {
                    printWindow.document.write(`
                        <html>
                          <head>
                            <title>Contract - ${escapeHtml(selectedContract.contractName || selectedContract.customRoleTitle || selectedContract.roleTitle?.title || 'Contract')}</title>
                            <style>
                              body { font-family: Arial, sans-serif; padding: 40px; line-height: 1.6; }
                              h1 { color: #333; }
                              .metadata { background: #f5f5f5; padding: 15px; margin-bottom: 20px; border-radius: 5px; }
                              .content { white-space: pre-wrap; }
                            </style>
                          </head>
                          <body>
                            <h1>${escapeHtml(selectedContract.contractName || selectedContract.customRoleTitle || selectedContract.roleTitle?.title || 'Contract')}</h1>
                            <div class="metadata">
                              <p><strong>Worker:</strong> ${escapeHtml(selectedContract.worker?.firstName)} ${escapeHtml(selectedContract.worker?.lastName)}</p>
                              <p><strong>Business:</strong> ${escapeHtml(selectedContract.business?.name)}</p>
                              <p><strong>Date:</strong> ${new Date().toLocaleDateString()}</p>
                            </div>
                            <div class="content">${escapeHtml(selectedContract.contractDocument)}</div>
                          </body>
                        </html>
                      `);
                    printWindow.document.close();
                    printWindow.print();
                  }
                }}
                data-testid="button-print-document"
              >
                <ExternalLink className="mr-2 h-4 w-4" />
                Print / Download
              </Button>
              <Button variant="outline" onClick={() => setShowContractDocument(false)} data-testid="button-close-document">
                Close
              </Button>
            </div>
          </div>
        ) : (
          <div className="text-center py-8 text-muted-foreground">
            <FileText className="mx-auto h-12 w-12 mb-3" />
            <p>No contract document available</p>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
