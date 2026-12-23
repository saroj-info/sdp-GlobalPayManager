import { ChevronUp, ChevronDown, Trash2, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "@/components/ui/select";
import type { ContractWizardState } from "@/features/contracts/hooks/useContractWizard";

export function PurchaseOrdersCard({ wizard }: { wizard: ContractWizardState }) {
  const {
    setShowPurchaseOrders, showPurchaseOrders, purchaseOrderLines, setPurchaseOrderLines,
    formData,
  } = wizard;

  return (
    <Card className="bg-secondary-50 border border-secondary-200">
      <CardContent className="p-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <h4 className="font-medium text-secondary-900">Purchase Orders / SOW</h4>
            <span className="text-xs text-secondary-500">(optional)</span>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setShowPurchaseOrders(!showPurchaseOrders)}
            className="text-xs"
          >
            {showPurchaseOrders ? <ChevronUp className="h-4 w-4 mr-1" /> : <ChevronDown className="h-4 w-4 mr-1" />}
            {showPurchaseOrders ? 'Collapse' : 'This contract has PO / SOW references'}
          </Button>
        </div>
        {showPurchaseOrders && (
          <div className="mt-4 space-y-3">
            {purchaseOrderLines.map((po, idx) => (
              <div key={idx} className="bg-white p-4 rounded-lg border border-secondary-200 space-y-3">
                <div className="flex justify-between items-center">
                  <span className="text-sm font-medium text-secondary-700">PO #{idx + 1}</span>
                  <Button type="button" variant="ghost" size="sm" className="h-7 w-7 p-0" onClick={() => setPurchaseOrderLines(purchaseOrderLines.filter((_: any, i: number) => i !== idx))}>
                    <Trash2 className="h-4 w-4 text-red-600" />
                  </Button>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div>
                    <Label className="text-xs">PO Number *</Label>
                    <Input className="h-9" value={po.poNumber} onChange={(e) => {
                      const u = [...purchaseOrderLines]; u[idx].poNumber = e.target.value; setPurchaseOrderLines(u);
                    }} placeholder="e.g. PO-2025-001" />
                  </div>
                  <div>
                    <Label className="text-xs">SOW Number</Label>
                    <Input className="h-9" value={po.sowNumber || ''} onChange={(e) => {
                      const u = [...purchaseOrderLines]; u[idx].sowNumber = e.target.value; setPurchaseOrderLines(u);
                    }} placeholder="e.g. SOW-2025-001" />
                  </div>
                  <div>
                    <Label className="text-xs">Project Name *</Label>
                    <Input className="h-9" value={po.projectName} onChange={(e) => {
                      const u = [...purchaseOrderLines]; u[idx].projectName = e.target.value; setPurchaseOrderLines(u);
                    }} placeholder="Project name" />
                  </div>
                  <div>
                    <Label className="text-xs">Authorised Value *</Label>
                    <Input className="h-9" type="number" step="0.01" value={po.authorisedValue} onChange={(e) => {
                      const u = [...purchaseOrderLines]; u[idx].authorisedValue = e.target.value; setPurchaseOrderLines(u);
                    }} placeholder="0.00" />
                  </div>
                  <div>
                    <Label className="text-xs">Currency</Label>
                    <Select value={po.currency} onValueChange={(v) => {
                      const u = [...purchaseOrderLines]; u[idx].currency = v; setPurchaseOrderLines(u);
                    }}>
                      <SelectTrigger className="h-9"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="AUD">AUD</SelectItem>
                        <SelectItem value="NZD">NZD</SelectItem>
                        <SelectItem value="USD">USD</SelectItem>
                        <SelectItem value="GBP">GBP</SelectItem>
                        <SelectItem value="SGD">SGD</SelectItem>
                        <SelectItem value="CAD">CAD</SelectItem>
                        <SelectItem value="EUR">EUR</SelectItem>
                        <SelectItem value="INR">INR</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <Label className="text-xs">Start Date</Label>
                    <Input className="h-9" type="date" value={po.startDate || ''} onChange={(e) => {
                      const u = [...purchaseOrderLines]; u[idx].startDate = e.target.value; setPurchaseOrderLines(u);
                    }} />
                  </div>
                  <div>
                    <Label className="text-xs">End Date</Label>
                    <Input className="h-9" type="date" value={po.endDate || ''} onChange={(e) => {
                      const u = [...purchaseOrderLines]; u[idx].endDate = e.target.value; setPurchaseOrderLines(u);
                    }} />
                  </div>
                  <div className="md:col-span-2">
                    <Label className="text-xs">Notes</Label>
                    <Input className="h-9" value={po.notes || ''} onChange={(e) => {
                      const u = [...purchaseOrderLines]; u[idx].notes = e.target.value; setPurchaseOrderLines(u);
                    }} placeholder="Additional notes" />
                  </div>
                </div>
              </div>
            ))}
            <Button type="button" variant="outline" size="sm" onClick={() => setPurchaseOrderLines([...purchaseOrderLines, { poNumber: '', sowNumber: '', projectName: '', authorisedValue: '', currency: formData.currency || 'AUD', startDate: '', endDate: '', notes: '' }])}>
              <Plus className="h-4 w-4 mr-1" />
              Add PO / SOW
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
