import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { BillingTermsAdminPanel } from "@/features/settings/components/billing-terms-admin-panel";
import { QuoteFeeDefaultsPanel } from "@/features/settings/components/quote-fee-defaults-panel";
import { CountryCostSettingsPanel } from "@/features/settings/components/country-cost-settings-panel";
import { useAdminPage } from "@/features/settings/hooks/useAdminPage";
import { ContractTemplatesTab } from "@/features/settings/components/admin/ContractTemplatesTab";
import { EmailTemplatesTab } from "@/features/settings/components/admin/EmailTemplatesTab";
import { EmailTemplateDialog } from "@/features/settings/components/admin/EmailTemplateDialog";
import { EmailPreviewDialog } from "@/features/settings/components/admin/EmailPreviewDialog";

export default function AdminPage() {
  const page = useAdminPage();
  const { templates } = page;


  const getEmploymentTypeBadge = (type: string) => {
    const variants: Record<string, { variant: "default" | "secondary" | "outline", color: string }> = {
      contractor: { variant: "outline", color: "text-blue-600" },
      permanent: { variant: "default", color: "text-green-600" },
      fixed_term: { variant: "secondary", color: "text-orange-600" },
      casual: { variant: "outline", color: "text-purple-600" },
      third_party_worker: { variant: "outline", color: "text-indigo-600" },
      zero_hours: { variant: "secondary", color: "text-pink-600" },
      at_will: { variant: "outline", color: "text-teal-600" },
      gig_worker: { variant: "outline", color: "text-cyan-600" },
      on_call: { variant: "secondary", color: "text-amber-600" },
      seasonal: { variant: "outline", color: "text-lime-600" },
      part_time: { variant: "secondary", color: "text-violet-600" },
    };
    
    const config = variants[type] || variants.contractor;
    
    return (
      <Badge variant={config.variant} className={config.color}>
        {type.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase())}
      </Badge>
    );
  };

  return (
    <div className="p-6 space-y-6">
      <Tabs defaultValue="templates" className="space-y-6">
        <TabsList>
          <TabsTrigger value="templates">Contract Templates</TabsTrigger>
          <TabsTrigger value="email-templates">Email Templates</TabsTrigger>
          <TabsTrigger value="cost-settings">Cost Settings</TabsTrigger>
          <TabsTrigger value="settings">System Settings</TabsTrigger>
        </TabsList>

        <ContractTemplatesTab page={page} getEmploymentTypeBadge={getEmploymentTypeBadge} />

        <EmailTemplatesTab page={page} />

        {/* Email Template Editing Dialog */}
        <EmailTemplateDialog page={page} />

        {/* Email Preview Dialog */}
        <EmailPreviewDialog page={page} />

        <TabsContent value="cost-settings" className="space-y-6">
          <CountryCostSettingsPanel />
        </TabsContent>

        <TabsContent value="settings" className="space-y-6">
          <BillingTermsAdminPanel />
          <QuoteFeeDefaultsPanel />
        </TabsContent>
      </Tabs>

    </div>
  );
}