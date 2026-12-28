import { useMemo, useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { usePageHeader } from "@/contexts/AuthenticatedLayoutContext";
import { Building2, Users, ExternalLink, ArrowLeft, Mail, CheckCircle2, XCircle, Eye, Send, X } from "lucide-react";
import { useLocation } from "wouter";
import { useToast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/queryClient";
import { readApiError } from "@/lib/apiError";

interface BusinessUser {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  userType: string;
  workerType?: 'employee' | 'contractor' | 'third_party_worker' | null;
  isActive: boolean;
  emailVerified?: boolean;
  phoneNumber?: string | null;
  createdAt?: string;
  lastLoginAt?: string | null;
  business?: {
    id: string;
    name: string;
    countryId: string;
    ownerId: string;
  } | null;
  country?: {
    id: string;
    name: string;
    code: string;
  } | null;
}

// Map (userType, workerType) → a display label. Owners (business_user)
// always read as "Owner"; worker users fall through to their workerType.
function getRoleLabel(user: BusinessUser): string {
  if (user.userType === 'business_user') return 'Owner';
  if (user.userType === 'third_party_business') return 'Third Party Business';
  if (user.userType === 'worker') {
    switch (user.workerType) {
      case 'employee': return 'Employee';
      case 'contractor': return 'Contractor';
      case 'third_party_worker': return 'Third Party Worker';
      default: return 'Worker';
    }
  }
  return user.userType;
}

// Subtle colour cues so the role is scannable at a glance without
// shouting from every card.
function getRoleBadgeClass(user: BusinessUser): string {
  if (user.userType === 'business_user') return 'text-blue-700 border-blue-300 bg-blue-50';
  if (user.userType === 'third_party_business') return 'text-purple-700 border-purple-300 bg-purple-50';
  if (user.userType === 'worker') {
    if (user.workerType === 'employee') return 'text-emerald-700 border-emerald-300 bg-emerald-50';
    if (user.workerType === 'contractor') return 'text-amber-700 border-amber-300 bg-amber-50';
    if (user.workerType === 'third_party_worker') return 'text-purple-700 border-purple-300 bg-purple-50';
  }
  return 'text-gray-700 border-gray-300 bg-gray-50';
}

interface BusinessUsersByCountry {
  country?: {
    id: string;
    name: string;
    code: string;
  } | null;
  users: BusinessUser[];
  businessCount: number;
  activeUserCount: number;
}

export default function BusinessUsersPage() {
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const [selectedUser, setSelectedUser] = useState<BusinessUser | null>(null);

  // Optional `?country=<id>` filter — set when navigating here from the
  // dashboard's "Business Users by Country" tab. When present, only that
  // country's group is shown so the page reflects the selected country
  // instead of dumping every country regardless of context.
  const countryFilter = useMemo(() => {
    if (typeof window === 'undefined') return null;
    const params = new URLSearchParams(window.location.search);
    return params.get('country');
  }, []);

  usePageHeader("Business Users Overview", "Business users, contractors, and agencies by country");

  const resendVerificationMutation = useMutation({
    mutationFn: async (email: string) =>
      apiRequest('POST', '/api/resend-verification', { email }),
    onSuccess: () => {
      toast({
        title: "Verification email sent",
        description: "If the account is unverified, a new verification email has been sent.",
      });
    },
    onError: (error: any) => {
      toast({
        title: "Failed to resend",
        description: error?.message || "Could not resend verification email.",
        variant: "destructive",
      });
    },
  });

  const { data: currentUser } = useQuery({
    queryKey: ["/api/auth/user"],
  });

  const { data: businessUsersByCountry = [], isLoading: loading, error } = useQuery({
    // Include the country filter in the queryKey so React Query refetches
    // when the URL `?country=` param changes (e.g. via the dashboard link).
    queryKey: ["/api/business-users-overview", countryFilter],
    queryFn: async () => {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };

      const token = localStorage.getItem('authToken');
      if (token) {
        headers["Authorization"] = `Bearer ${token}`;
      }

      // Server-side filtering: pass the country down so the response only
      // contains users associated with this country (via worker.countryId
      // or business.accessibleCountries).
      const url = countryFilter
        ? `/api/business-users-overview?country=${encodeURIComponent(countryFilter)}`
        : '/api/business-users-overview';
      const response = await fetch(url, {
        method: 'GET',
        headers,
        cache: 'no-store',
      });

      if (!response.ok) {
        throw await readApiError(response);
      }
      
      return response.json();
    },
    enabled: !!(currentUser as any)?.sdpRole,
  });

  if (!(currentUser as any)?.sdpRole) {
    return (
      <div className="p-6">
        <Card>
          <CardContent className="p-6">
            <p className="text-gray-600">You need SDP admin permissions to view business users.</p>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="p-6">
        <div className="flex items-center justify-center h-64">
          <div className="text-center">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600 mx-auto"></div>
            <p className="mt-2 text-gray-600">Loading business users...</p>
          </div>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-6">
        <Card>
          <CardContent className="p-6">
            <p className="text-red-600">Failed to load business users data. Please try again later.</p>
          </CardContent>
        </Card>
      </div>
    );
  }

  // The API now does the country narrowing itself — `businessUsersByCountry`
  // already contains only the requested country's group when `?country=` is
  // set, so we just render whatever the server returned. The country header
  // pill below still needs `selectedCountry` for its label.
  const visibleCountries: BusinessUsersByCountry[] = businessUsersByCountry;
  const selectedCountry = countryFilter && businessUsersByCountry.length > 0
    ? businessUsersByCountry[0].country ?? null
    : null;

  const totalUsers = visibleCountries.reduce((sum: number, country: BusinessUsersByCountry) => sum + country.activeUserCount, 0);
  const totalBusinesses = visibleCountries.reduce((sum: number, country: BusinessUsersByCountry) => sum + country.businessCount, 0);


  return (
    <div className="p-6">
      <div className="flex items-center justify-between mb-6">
        <div>
          <div className="flex items-center gap-4 mb-2">
            <Button 
              variant="outline" 
              size="sm"
              onClick={() => setLocation('/dashboard')}
              data-testid="button-back-to-dashboard"
            >
              <ArrowLeft className="w-4 h-4 mr-2" />
              Back to Dashboard
            </Button>
            <h1 className="text-3xl font-bold text-gray-900" data-testid="heading-business-users">
              Business Users Overview
            </h1>
          </div>
          <p className="text-gray-600">
            Manage and view all business users, contractors, and agencies registered in the platform
          </p>
          {countryFilter && (
            <div className="mt-3 flex items-center gap-2">
              <Badge
                variant="outline"
                className="text-blue-700 border-blue-300 bg-blue-50 gap-1"
                data-testid="badge-country-filter"
              >
                Filtered: {selectedCountry?.name || countryFilter}
              </Badge>
              <Button
                variant="ghost"
                size="sm"
                className="h-7 text-xs"
                onClick={() => setLocation('/business-users')}
                data-testid="button-clear-country-filter"
              >
                <X className="h-3 w-3 mr-1" />
                Clear filter
              </Button>
            </div>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
        <Card>
          <CardContent className="p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-gray-600">Total Users</p>
                <p className="text-2xl font-bold text-blue-600">{totalUsers}</p>
              </div>
              <Users className="h-8 w-8 text-blue-600" />
            </div>
          </CardContent>
        </Card>
        
        <Card>
          <CardContent className="p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-gray-600">Total Businesses</p>
                <p className="text-2xl font-bold text-green-600">{totalBusinesses}</p>
              </div>
              <Building2 className="h-8 w-8 text-green-600" />
            </div>
          </CardContent>
        </Card>
        
        <Card>
          <CardContent className="p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-gray-600">Countries</p>
                <p className="text-2xl font-bold text-purple-600">{visibleCountries.length}</p>
              </div>
              <ExternalLink className="h-8 w-8 text-purple-600" />
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="space-y-6">
        {visibleCountries.length > 0 ? (
          visibleCountries.map((countryData: BusinessUsersByCountry) => (
            <Card key={countryData.country?.id || 'unknown'}>
              <CardHeader>
                <CardTitle className="flex items-center gap-3">
                  <Building2 className="w-6 h-6 text-blue-600" />
                  {countryData.country?.name || 'Unknown Country'} ({countryData.country?.code || 'N/A'})
                </CardTitle>
                <CardDescription>
                  {countryData.activeUserCount} active users across {countryData.businessCount} businesses
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="space-y-4">
                  {countryData.users.length > 0 ? (
                    countryData.users.map((user: BusinessUser) => (
                      <div key={user.id} className="flex items-center justify-between p-4 border rounded-lg hover:bg-gray-50 transition-colors">
                        <div className="flex items-center gap-4">
                          <div className="w-10 h-10 bg-blue-100 rounded-full flex items-center justify-center">
                            <Users className="w-5 h-5 text-blue-600" />
                          </div>
                          <div>
                            <div className="font-semibold text-gray-900">
                              {user.firstName} {user.lastName}
                            </div>
                            <div className="text-sm text-gray-600">{user.email}</div>
                            <div className="text-sm font-medium text-blue-600">
                              {user.business?.name || ''}
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center gap-3">
                          <Badge
                            variant={user.isActive ? "default" : "secondary"}
                            data-testid={`badge-status-${user.id}`}
                          >
                            {user.isActive ? "Active" : "Inactive"}
                          </Badge>
                          {user.emailVerified ? (
                            <Badge variant="outline" className="text-green-700 border-green-300 bg-green-50">
                              <CheckCircle2 className="w-3 h-3 mr-1" /> Verified
                            </Badge>
                          ) : (
                            <Badge variant="outline" className="text-orange-700 border-orange-300 bg-orange-50">
                              <XCircle className="w-3 h-3 mr-1" /> Unverified
                            </Badge>
                          )}
                          <Badge
                            variant="outline"
                            className={getRoleBadgeClass(user)}
                            data-testid={`badge-role-${user.id}`}
                          >
                            {getRoleLabel(user)}
                          </Badge>
                          {!user.emailVerified && (
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => resendVerificationMutation.mutate(user.email)}
                              disabled={resendVerificationMutation.isPending}
                              data-testid={`button-resend-verification-${user.id}`}
                            >
                              <Send className="w-4 h-4 mr-1" />
                              {resendVerificationMutation.isPending ? "Sending..." : "Resend"}
                            </Button>
                          )}
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => setSelectedUser(user)}
                            data-testid={`button-view-details-${user.id}`}
                          >
                            <Eye className="w-4 h-4 mr-1" /> View Details
                          </Button>
                        </div>
                      </div>
                    ))
                  ) : (
                    <div className="text-center py-8 text-gray-500">
                      No business users found in {countryData.country?.name || 'this country'}
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>
          ))
        ) : (
          <Card>
            <CardContent className="p-6">
              <div className="text-center py-8 text-gray-500">
                <Building2 className="w-12 h-12 text-gray-400 mx-auto mb-4" />
                <p className="text-lg font-medium">No Business Users Found</p>
                <p className="text-sm">No business users have been registered yet.</p>
              </div>
            </CardContent>
          </Card>
        )}
      </div>

      <Dialog open={!!selectedUser} onOpenChange={(open) => !open && setSelectedUser(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Business User Details</DialogTitle>
            <DialogDescription>Full details about this business user.</DialogDescription>
          </DialogHeader>
          {selectedUser && (
            <div className="space-y-3 text-sm">
              <div className="grid grid-cols-3 gap-2">
                <span className="text-gray-500">Name</span>
                <span className="col-span-2 font-medium">{selectedUser.firstName} {selectedUser.lastName}</span>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <span className="text-gray-500">Email</span>
                <span className="col-span-2 font-medium break-all">{selectedUser.email}</span>
              </div>
              {selectedUser.phoneNumber && (
                <div className="grid grid-cols-3 gap-2">
                  <span className="text-gray-500">Phone</span>
                  <span className="col-span-2 font-medium">{selectedUser.phoneNumber}</span>
                </div>
              )}
              <div className="grid grid-cols-3 gap-2">
                <span className="text-gray-500">User Type</span>
                <span className="col-span-2 font-medium">
                  {selectedUser.userType === 'business_user' ? 'Business User' :
                   selectedUser.userType === 'worker' ? 'Worker' :
                   selectedUser.userType === 'third_party_business' ? 'Third Party' : selectedUser.userType}
                </span>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <span className="text-gray-500">Status</span>
                <span className="col-span-2">
                  <Badge variant={selectedUser.isActive ? "default" : "secondary"}>
                    {selectedUser.isActive ? "Active" : "Inactive"}
                  </Badge>
                </span>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <span className="text-gray-500">Email Verified</span>
                <span className="col-span-2">
                  {selectedUser.emailVerified ? (
                    <Badge variant="outline" className="text-green-700 border-green-300 bg-green-50">
                      <CheckCircle2 className="w-3 h-3 mr-1" /> Verified
                    </Badge>
                  ) : (
                    <Badge variant="outline" className="text-orange-700 border-orange-300 bg-orange-50">
                      <XCircle className="w-3 h-3 mr-1" /> Unverified
                    </Badge>
                  )}
                </span>
              </div>
              {selectedUser.business && (
                <div className="grid grid-cols-3 gap-2">
                  <span className="text-gray-500">Business</span>
                  <span className="col-span-2 font-medium">{selectedUser.business.name}</span>
                </div>
              )}
              {selectedUser.country && (
                <div className="grid grid-cols-3 gap-2">
                  <span className="text-gray-500">Country</span>
                  <span className="col-span-2 font-medium">{selectedUser.country.name} ({selectedUser.country.code})</span>
                </div>
              )}
              {selectedUser.createdAt && (
                <div className="grid grid-cols-3 gap-2">
                  <span className="text-gray-500">Joined</span>
                  <span className="col-span-2 font-medium">{new Date(selectedUser.createdAt).toLocaleString()}</span>
                </div>
              )}
              {selectedUser.lastLoginAt && (
                <div className="grid grid-cols-3 gap-2">
                  <span className="text-gray-500">Last Login</span>
                  <span className="col-span-2 font-medium">{new Date(selectedUser.lastLoginAt).toLocaleString()}</span>
                </div>
              )}
            </div>
          )}
          <DialogFooter className="flex-col sm:flex-row gap-2">
            {selectedUser && !selectedUser.emailVerified && (
              <Button
                onClick={() => resendVerificationMutation.mutate(selectedUser.email)}
                disabled={resendVerificationMutation.isPending}
              >
                <Mail className="w-4 h-4 mr-2" />
                {resendVerificationMutation.isPending ? "Sending..." : "Resend Verification Email"}
              </Button>
            )}
            <Button variant="outline" onClick={() => setSelectedUser(null)}>Close</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}