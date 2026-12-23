import type { ReactElement } from "react";
import { Plus, MapPin, Users, Edit, Trash2, FileText } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardHeader, CardTitle, CardContent, CardDescription } from "@/components/ui/card";
import { TabsContent } from "@/components/ui/tabs";
import { type ContractTemplate } from "@/features/settings/lib/contractTemplateForm";
import type { AdminPageState } from "@/features/settings/hooks/useAdminPage";
import { ContractTemplateDialog } from "./ContractTemplateDialog";

/** Tab: contract templates. */
export function ContractTemplatesTab({
  page,
  getEmploymentTypeBadge,
}: {
  page: AdminPageState;
  getEmploymentTypeBadge: (type: string) => ReactElement;
}) {
  const {
    setIsTemplateDialogOpen, countries, isLoadingTemplates, templates, handleEdit, handleDelete,
  } = page;

  return (
    <TabsContent value="templates" className="space-y-6">
      {/* Templates Header */}
      <div className="flex justify-between items-center">
        <div>
          <h2 className="text-2xl font-semibold">Contract Templates</h2>
          <p className="text-muted-foreground">
            Manage contract templates for different employment types and countries
          </p>
        </div>
    
        <ContractTemplateDialog page={page} />
      </div>

      {/* Templates Grid */}
      {isLoadingTemplates ? (
        <div className="animate-pulse space-y-4">
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {[...Array(6)].map((_, i) => (
              <div key={i} className="h-48 bg-gray-200 rounded"></div>
            ))}
          </div>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {templates?.map((template: ContractTemplate) => (
            <Card key={template.id} className="hover:shadow-md transition-shadow">
              <CardHeader className="pb-3">
                <div className="flex items-start justify-between">
                  <div className="space-y-1">
                    <CardTitle className="text-lg leading-tight">
                      {template.name}
                    </CardTitle>
                    <div className="flex items-center gap-2">
                      {getEmploymentTypeBadge(template.employmentType)}
                      {!template.isActive && (
                        <Badge variant="destructive">Inactive</Badge>
                      )}
                    </div>
                  </div>
                </div>
              </CardHeader>
          
              <CardContent className="space-y-3">
                <div className="space-y-2">
                  <div className="flex items-center gap-2 text-sm">
                    <MapPin className="h-3 w-3 text-muted-foreground" />
                    <span className="text-muted-foreground">Country:</span>
                    <span className="font-medium">
                      {template.country?.name || (
                        <Badge variant="secondary" className="text-xs">
                          Global Template
                        </Badge>
                      )}
                    </span>
                  </div>
              
                  {template.uploadedByUser && (
                    <div className="flex items-center gap-2 text-sm">
                      <Users className="h-3 w-3 text-muted-foreground" />
                      <span className="text-muted-foreground">Created by:</span>
                      <span className="font-medium">
                        {template.uploadedByUser.firstName} {template.uploadedByUser.lastName}
                      </span>
                    </div>
                  )}

                  <div className="text-xs text-muted-foreground">
                    Created: {new Date(template.createdAt).toLocaleDateString()}
                  </div>
                </div>

                <div className="flex gap-2 pt-2">
                  <Button 
                    variant="outline" 
                    size="sm" 
                    className="flex-1"
                    onClick={() => handleEdit(template)}
                  >
                    <Edit className="mr-1 h-3 w-3" />
                    Edit
                  </Button>
                  <Button 
                    variant="outline" 
                    size="sm" 
                    onClick={() => handleDelete(template.id)}
                  >
                    <Trash2 className="h-3 w-3" />
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Empty State */}
      {templates?.length === 0 && (
        <Card className="text-center py-12">
          <CardContent>
            <FileText className="mx-auto h-12 w-12 text-muted-foreground/50 mb-4" />
            <CardTitle className="text-xl mb-2">No Contract Templates</CardTitle>
            <CardDescription className="mb-4">
              Create your first contract template to enable contract generation for different countries and employment types.
            </CardDescription>
            <Button onClick={() => setIsTemplateDialogOpen(true)}>
              <Plus className="mr-2 h-4 w-4" />
              Create First Template
            </Button>
          </CardContent>
        </Card>
      )}
    </TabsContent>
  );
}
