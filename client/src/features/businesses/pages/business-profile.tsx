/**
 * Business Profile — where a business user fills in their business address,
 * country, registration number and optional tax number, and uploads the
 * business logo shown in place of the SDP Global Pay logo.
 *
 * Business users land here after login while details are missing (the gate is
 * in features/dashboard/pages/dashboard.tsx) and can skip; contracts cannot be created
 * until the details are saved. Rules for "missing" and the per-country labels
 * live in shared/businessProfile.ts. SDP admins edit the same details from
 * the Businesses page (../components/business-details-dialog.tsx).
 */

import { useEffect, useState } from "react";
import { useLocation } from "wouter";
import { useMutation, useQuery } from "@tanstack/react-query";
import { AlertTriangle, Building2 } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { PageLoader } from "@/components/ui/loader";
import { BusinessDetailsForm } from "@/features/businesses/components/business-details-form";
import { BusinessLogoUploader } from "@/features/businesses/components/business-logo-uploader";
import { EmployingEntityRequest, invalidateEntityQueries } from "@/features/businesses/components/employing-entity-request";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/hooks/useAuth";
import { usePageHeader } from "@/contexts/AuthenticatedLayoutContext";
import { markPromptedForBusinessProfile } from "@/features/businesses/lib/businessProfilePrompt";
import {
  describeMissingBusinessDetails,
  getMissingBusinessDetails,
  requiresBusinessProfile,
  type UpdateBusinessProfileInput,
} from "@shared/businessProfile";
import type { Business } from "@shared/schema";
import { extractApiErrorMessage } from "@/lib/apiError";

export default function BusinessProfile() {
  const { user, isAuthenticated, authReady } = useAuth();
  const [, setLocation] = useLocation();
  usePageHeader("Business Profile", "Your business address, registration details and logo");

  const isBusinessUser = user?.userType === "business_user";

  // Only for the business view; everyone else goes back to their dashboard.
  useEffect(() => {
    if (authReady && isAuthenticated && !isBusinessUser) {
      setLocation("/", { replace: true });
    }
  }, [authReady, isAuthenticated, isBusinessUser, setLocation]);

  // Reaching this page counts as this login's prompt, so "Skip for now" (or a
  // later dashboard visit) does not bounce straight back here.
  useEffect(() => {
    markPromptedForBusinessProfile();
  }, []);

  if (!authReady) return <PageLoader label="Loading business profile" />;

  if (!isAuthenticated || !user) {
    window.location.href = "/login";
    return null;
  }

  if (!isBusinessUser) return null;

  const business = user.business;
  // No business yet, or a host-client login: nothing to fill in here.
  if (!business || !requiresBusinessProfile(business)) {
    return (
      <div className="min-h-full bg-muted/30">
        <div className="mx-auto max-w-2xl p-6">
          <div className="rounded-xl border bg-card p-10 text-center shadow-sm" data-testid="notice-business-profile-unavailable">
            <Building2 className="mx-auto h-10 w-10 text-muted-foreground/40" />
            <h3 className="mt-3 text-base font-semibold">
              {business ? "No business details to fill in" : "Your business isn't set up yet"}
            </h3>
            <p className="mt-1 text-sm text-muted-foreground">
              {business
                ? "Business details are not needed for this account."
                : "Business details can be added once your business has been set up."}
            </p>
          </div>
        </div>
      </div>
    );
  }

  return <BusinessProfileForm business={business} />;
}

// Write the saved row into the cached user instead of refetching, so the
// sidebar logo, the reminder bar and the contract block update in the same
// step. Also refreshes any business list in the cache.
function applyUpdatedBusiness(updated: Business) {
  queryClient.setQueryData(["/api/auth/user"], (old: any) => (old ? { ...old, business: updated } : old));
  queryClient.invalidateQueries({
    predicate: (q) => typeof q.queryKey[0] === "string" && q.queryKey[0].startsWith("/api/businesses"),
  });
}

type ProfileTab = "details" | "employing";

/** `?tab=employing` opens the request tab (dashboard card, decision email). Kept in the URL
 *  because the page remounts when the cached user changes (client/CLAUDE.md pitfall 2). */
function readTab(): ProfileTab {
  try {
    return new URLSearchParams(window.location.search).get("tab") === "employing" ? "employing" : "details";
  } catch {
    return "details";
  }
}

function BusinessProfileForm({ business }: { business: Business }) {
  const { toast } = useToast();
  const [, setLocation] = useLocation();
  const [tab, setTabState] = useState<ProfileTab>(readTab);
  const setTab = (next: ProfileTab) => {
    setTabState(next);
    try {
      const url = new URL(window.location.href);
      if (next === "details") url.searchParams.delete("tab");
      else url.searchParams.set("tab", next);
      window.history.replaceState(window.history.state, "", url.toString());
    } catch { /* ignore */ }
  };

  // Same list (and cache entry) the app shell loads.
  const { data: countries = [] } = useQuery<Array<{ id: string; name: string }>>({
    queryKey: ["/api/countries"],
  });

  const missing = getMissingBusinessDetails(business);
  const isIncomplete = missing.length > 0;

  const saveMutation = useMutation({
    mutationFn: async (values: UpdateBusinessProfileInput) => {
      const res = await apiRequest("PATCH", "/api/businesses/me", values);
      return (await res.json()) as Business;
    },
    // Callbacks stay here, not on mutate(): updating the cached user re-renders
    // the router, which remounts this page (inline route components), and
    // per-call callbacks are dropped once the calling component is gone.
    onSuccess: (updated) => {
      const cachedUser = queryClient.getQueryData<{ business?: Business | null }>(["/api/auth/user"]);
      const wasIncomplete = getMissingBusinessDetails(cachedUser?.business).length > 0;

      toast({
        title: "Business details saved",
        description: wasIncomplete ? "Your business profile is complete." : "Your business profile has been updated.",
      });
      applyUpdatedBusiness(updated);
      // The request tab shows a snapshot of these details.
      void invalidateEntityQueries();
      if (wasIncomplete) setLocation("/dashboard");
    },
    onError: (err) => {
      toast({
        title: "Couldn't save business details",
        description: extractApiErrorMessage(err, "Please try again."),
        variant: "destructive",
      });
    },
  });

  return (
    <div className="min-h-full bg-muted/30">
      <div className="mx-auto max-w-2xl space-y-6 p-6">
        {isIncomplete && (
          <Alert className="border-amber-200 bg-amber-50" data-testid="alert-business-profile-incomplete">
            <AlertTriangle className="h-4 w-4 text-amber-600" />
            <AlertDescription className="text-amber-800 text-sm">
              Missing: {describeMissingBusinessDetails(missing, business.registrationCountryId)}. You cannot create
              contracts until these details are saved.
            </AlertDescription>
          </Alert>
        )}

        <Tabs value={tab} onValueChange={(v) => setTab(v as ProfileTab)}>
          <TabsList className="grid w-full grid-cols-2">
            <TabsTrigger value="details" data-testid="tab-business-details">Business details</TabsTrigger>
            <TabsTrigger value="employing" data-testid="tab-business-employing">Engage workers through your business</TabsTrigger>
          </TabsList>

          <TabsContent value="details" className="space-y-6">
        <Card>
          <CardHeader>
            <CardTitle>Business details</CardTitle>
            <CardDescription>The registered details of your business.</CardDescription>
          </CardHeader>
          <CardContent>
            <BusinessDetailsForm
              business={business}
              countries={countries}
              onSubmit={(values) => saveMutation.mutate(values)}
              isSaving={saveMutation.isPending}
              secondaryAction={isIncomplete ? (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setLocation("/dashboard")}
                  disabled={saveMutation.isPending}
                  data-testid="button-skip-business-profile"
                >
                  Skip for now
                </Button>
              ) : undefined}
            />
          </CardContent>
        </Card>

        <Card data-testid="card-business-logo">
          <CardHeader>
            <CardTitle>Business logo</CardTitle>
            <CardDescription>Shown to you and your workers in the app in place of the SDP Global Pay logo.</CardDescription>
          </CardHeader>
          <CardContent>
            <BusinessLogoUploader business={business} onUpdated={applyUpdatedBusiness} />
          </CardContent>
        </Card>

          </TabsContent>

          <TabsContent value="employing">
            <Card data-testid="card-employing-entity">
              <CardContent className="pt-6">
                <EmployingEntityRequest onEditProfile={() => setTab("details")} />
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
}
