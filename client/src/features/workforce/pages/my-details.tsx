import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { User, Building, CreditCard, FileText, Globe, AlertTriangle } from "lucide-react";
import { PageLoader } from "@/components/ui/loader";
import { useMyDetails } from "@/features/workforce/hooks/useMyDetails";
import { PersonalDetailsTab } from "@/features/workforce/components/my-details/PersonalDetailsTab";
import { BusinessDetailsTab } from "@/features/workforce/components/my-details/BusinessDetailsTab";
import { BankDetailsTab } from "@/features/workforce/components/my-details/BankDetailsTab";
import { TaxDetailsTab } from "@/features/workforce/components/my-details/TaxDetailsTab";

export default function MyDetailsPage() {
  const page = useMyDetails();
  const { user, isAuthenticated, isLoading, workerProfile, profileLoading, countryId, country } = page;


  if (isLoading || profileLoading) {
    return <PageLoader label="Loading your details" />;
  }

  if (!isAuthenticated || (user as any)?.userType !== 'worker') {
    return null;
  }

  const isContractor = workerProfile?.workerType === 'contractor';
  const isEmployee = workerProfile?.workerType === 'employee';

  return (
    <div className="p-6">
      <div className="max-w-4xl mx-auto space-y-6">
            
            {/* Worker Type Badge */}
            <div className="flex items-center justify-between">
              <div className="flex items-center space-x-2">
                <Badge variant={isEmployee ? "default" : "secondary"} className="text-sm">
                  {workerProfile?.workerType === 'employee' ? 'Employee' : 'Contractor'}
                </Badge>
                {isContractor && (
                  <Badge variant="outline" className="text-sm">
                    {workerProfile?.businessStructure?.replace('_', ' ').replace(/\b\w/g, l => l.toUpperCase())}
                  </Badge>
                )}
                <Badge variant="outline" className="text-sm flex items-center gap-1" data-testid="chip-worker-country">
                  <Globe className="h-3 w-3" />
                  {country ? country.name : 'Country not set'}
                </Badge>
              </div>
            </div>

            {!countryId && (
              <Alert className="border-amber-200 bg-amber-50" data-testid="notice-worker-country">
                <AlertTriangle className="h-4 w-4 text-amber-600" />
                <AlertDescription className="text-amber-800 text-sm">
                  Set your country under Personal details to see the right business, bank and tax fields for where you work.
                </AlertDescription>
              </Alert>
            )}

            <Tabs defaultValue="personal" className="space-y-6">
              <TabsList className="grid w-full grid-cols-4">
                <TabsTrigger value="personal" className="flex items-center gap-2">
                  <User className="h-4 w-4" />
                  Personal
                </TabsTrigger>
                {isContractor && (
                  <TabsTrigger value="business" className="flex items-center gap-2">
                    <Building className="h-4 w-4" />
                    Business
                  </TabsTrigger>
                )}
                <TabsTrigger value="bank" className="flex items-center gap-2">
                  <CreditCard className="h-4 w-4" />
                  Banking
                </TabsTrigger>
                {isEmployee && (
                  <TabsTrigger value="tax" className="flex items-center gap-2">
                    <FileText className="h-4 w-4" />
                    Tax Details
                  </TabsTrigger>
                )}
              </TabsList>

              {/* Personal Details */}
              <PersonalDetailsTab page={page} />

              {/* Business Details (Contractors only) */}
              {isContractor && (
                <BusinessDetailsTab page={page} />
              )}

              {/* Bank Details */}
              <BankDetailsTab page={page} isContractor={isContractor} isEmployee={isEmployee} />

              {/* Tax Details (Employees only) */}
              {isEmployee && (
                <TaxDetailsTab page={page} />
              )}
            </Tabs>
          </div>
    </div>
  );
}