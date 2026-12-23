/** The route table: every page of the app. The first matching path wins. */
import { Switch, Route } from "wouter";
import { useAuth } from "@/hooks/useAuth";
import { AuthenticatedLayout } from "@/components/layout/AuthenticatedLayout";
import Landing from "@/features/public/pages/landing";
import Signup from "@/features/auth/pages/signup";
import BusinessSetup from "@/features/businesses/pages/business-setup";
import Dashboard from "@/features/dashboard/pages/dashboard";
import Workforce from "@/features/workforce/pages/workforce";
import Contracts from "@/features/contracts/pages/contracts";
import Timesheets from "@/features/timesheets/pages/timesheets";
import LeaveRequests from "@/features/leave/pages/leave-requests";
import Payslips from "@/features/payslips/pages/payslips";
import Invoices from "@/features/invoices/pages/invoices";
import SdpInvoices from "@/features/invoices/pages/sdp-invoices";
import WorkerOnboarding from "@/features/workforce/pages/worker-onboarding";
import MyDetails from "@/features/workforce/pages/my-details";
import Leave from "@/features/leave/pages/leave";
import WorkerInvoices from "@/features/invoices/pages/worker-invoices";
import Benefits from "@/features/workforce/pages/benefits";
import Admin from "@/features/settings/pages/admin";
import PayItems from "@/features/contracts/pages/pay-items";
import Quotes from "@/features/quotes/pages/quotes";
import QuoteEditor from "@/features/quotes/pages/quote-editor";
import UserManagement from "@/features/users/pages/user-management";
import BusinessUsers from "@/features/users/pages/business-users";
import SdpBusinesses from "@/features/businesses/pages/sdp-businesses";
import EmployingEntities from "@/features/businesses/pages/employing-entities";
import CountryManagement from "@/features/countries/pages/country-management";
import AuAwards from "@/features/awards/pages/au-awards";
import AiSettings from "@/features/ai/pages/ai-settings";
import Resources from "@/features/public/pages/resources";
import CountryGuides from "@/features/public/pages/country-guides";
import Solutions from "@/features/public/pages/solutions";
import SignContract from "@/features/contracts/pages/sign-contract";
import HowItWorks from "@/features/public/pages/how-it-works";
import Pricing from "@/features/public/pages/pricing";
import Contact from "@/features/public/pages/contact";
import Login from "@/features/auth/pages/login";
import ForgotPassword from "@/features/auth/pages/forgot-password";
import ResetPassword from "@/features/auth/pages/reset-password";
import Reports from "@/features/reports/pages/reports";
import AcceptBusinessInvitation from "@/features/auth/pages/accept-business-invitation";
import AcceptSdpInvite from "@/features/auth/pages/accept-sdp-invite";
import Settings from "@/features/settings/pages/settings";
import SecuritySettings from "@/features/settings/pages/security-settings";
import BusinessProfile from "@/features/businesses/pages/business-profile";
import TeamMembers from "@/features/users/pages/team-members";
import InviteBusiness from "@/features/businesses/pages/invite-business";
import NewClientInvoice from "@/features/invoices/pages/new-client-invoice";
import InvoiceView from "@/features/invoices/pages/invoice-view";
import TimesheetApproval from "@/features/timesheets/pages/timesheet-approval";
import QuoteResponse from "@/features/quotes/pages/quote-response";
import PurchaseOrders from "@/features/contracts/pages/purchase-orders";
import NotFound from "@/features/public/pages/not-found";
import TermsOfService from "@/features/public/pages/terms-of-service";
import PrivacyPolicy from "@/features/public/pages/privacy-policy";

// Loading skeleton component
function AuthLoadingSkeleton() {
  return (
    <div className="flex h-screen bg-gray-50">
      <div className="w-64 bg-white border-r border-gray-200 animate-pulse">
        <div className="p-6 space-y-4">
          <div className="h-8 bg-gray-300 rounded"></div>
          <div className="space-y-2">
            <div className="h-4 bg-gray-200 rounded"></div>
            <div className="h-4 bg-gray-200 rounded"></div>
            <div className="h-4 bg-gray-200 rounded"></div>
          </div>
        </div>
      </div>
      <main className="flex-1">
        <div className="p-6 space-y-6">
          <div className="h-8 bg-gray-300 rounded w-1/3 animate-pulse"></div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            <div className="h-32 bg-gray-200 rounded animate-pulse"></div>
            <div className="h-32 bg-gray-200 rounded animate-pulse"></div>
            <div className="h-32 bg-gray-200 rounded animate-pulse"></div>
            <div className="h-32 bg-gray-200 rounded animate-pulse"></div>
          </div>
        </div>
      </main>
    </div>
  );
}

export function Router() {
  const { user, isAuthenticated, authReady } = useAuth();

  return (
    <Switch>
      {/* Public routes - always accessible */}
      <Route path="/signup" component={Signup} />
      <Route path="/solutions" component={Solutions} />
      <Route path="/country-guides" component={CountryGuides} />
      {/* Public for visitors; authenticated users get the standard app shell
          (the page's Header needs AuthenticatedLayoutContext). */}
      <Route path="/resources" component={() => {
        if (!authReady) return <AuthLoadingSkeleton />;
        return isAuthenticated
          ? <AuthenticatedLayout><Resources /></AuthenticatedLayout>
          : <Resources />;
      }} />
      <Route path="/how-it-works" component={HowItWorks} />
      <Route path="/pricing" component={Pricing} />
      <Route path="/contact" component={Contact} />
      <Route path="/login" component={Login} />
      <Route path="/forgot-password" component={ForgotPassword} />
      <Route path="/reset-password/:token" component={ResetPassword} />
      <Route path="/reset-password" component={ResetPassword} />
      <Route path="/sign/:token" component={SignContract} />
      {/* Same page: a contract signed outside the platform is acknowledged from a summary. */}
      <Route path="/acknowledge/:token" component={SignContract} />
      <Route path="/invite/business/:token" component={AcceptBusinessInvitation} />
      <Route path="/invite/:token" component={AcceptSdpInvite} />
      <Route path="/invoice/view/:token" component={InvoiceView} />
      <Route path="/timesheet-approval/:token" component={TimesheetApproval} />
      {/* The Accept / Reject links in a quote email (public; not under /quotes/, which is protected). */}
      <Route path="/quote-response/:token" component={QuoteResponse} />
      <Route path="/terms-of-service" component={TermsOfService} />
      <Route path="/privacy-policy" component={PrivacyPolicy} />
      
      {/* Protected routes - require auth to be ready */}
      <Route path="/" component={() => {
        if (!authReady) return <AuthLoadingSkeleton />;
        return isAuthenticated ? <AuthenticatedLayout><Dashboard /></AuthenticatedLayout> : <Landing />;
      }} />
      <Route path="/dashboard" component={() => {
        if (!authReady) return <AuthLoadingSkeleton />;
        return <AuthenticatedLayout><Dashboard /></AuthenticatedLayout>;
      }} />
      <Route path="/workforce" component={() => {
        if (!authReady) return <AuthLoadingSkeleton />;
        return <AuthenticatedLayout><Workforce /></AuthenticatedLayout>;
      }} />
      <Route path="/contracts" component={() => {
        if (!authReady) return <AuthLoadingSkeleton />;
        return <AuthenticatedLayout><Contracts /></AuthenticatedLayout>;
      }} />
      <Route path="/timesheets" component={() => {
        if (!authReady) return <AuthLoadingSkeleton />;
        return <AuthenticatedLayout><Timesheets /></AuthenticatedLayout>;
      }} />
      <Route path="/leave-requests" component={() => {
        if (!authReady) return <AuthLoadingSkeleton />;
        return <AuthenticatedLayout><LeaveRequests /></AuthenticatedLayout>;
      }} />
      <Route path="/payslips" component={() => {
        if (!authReady) return <AuthLoadingSkeleton />;
        return <AuthenticatedLayout><Payslips /></AuthenticatedLayout>;
      }} />
      <Route path="/invoices/new-client" component={() => {
        if (!authReady) return <AuthLoadingSkeleton />;
        return <AuthenticatedLayout><NewClientInvoice /></AuthenticatedLayout>;
      }} />
      <Route path="/invoices" component={() => {
        if (!authReady) return <AuthLoadingSkeleton />;
        return <AuthenticatedLayout><Invoices /></AuthenticatedLayout>;
      }} />
      <Route path="/sdp-invoices" component={() => {
        if (!authReady) return <AuthLoadingSkeleton />;
        return <AuthenticatedLayout><SdpInvoices /></AuthenticatedLayout>;
      }} />
      <Route path="/reports" component={() => {
        if (!authReady) return <AuthLoadingSkeleton />;
        return <AuthenticatedLayout><Reports /></AuthenticatedLayout>;
      }} />
      <Route path="/onboarding" component={() => {
        if (!authReady) return <AuthLoadingSkeleton />;
        return <AuthenticatedLayout><WorkerOnboarding /></AuthenticatedLayout>;
      }} />
      <Route path="/my-details" component={() => {
        if (!authReady) return <AuthLoadingSkeleton />;
        return <AuthenticatedLayout><MyDetails /></AuthenticatedLayout>;
      }} />
      <Route path="/leave" component={() => {
        if (!authReady) return <AuthLoadingSkeleton />;
        return <AuthenticatedLayout><Leave /></AuthenticatedLayout>;
      }} />
      <Route path="/worker-invoices" component={() => {
        if (!authReady) return <AuthLoadingSkeleton />;
        return <AuthenticatedLayout><WorkerInvoices /></AuthenticatedLayout>;
      }} />
      <Route path="/benefits" component={() => {
        if (!authReady) return <AuthLoadingSkeleton />;
        return <AuthenticatedLayout><Benefits /></AuthenticatedLayout>;
      }} />
      <Route path="/platform-config" component={() => {
        if (!authReady) return <AuthLoadingSkeleton />;
        return <AuthenticatedLayout><Admin /></AuthenticatedLayout>;
      }} />
      <Route path="/quotes/new" component={() => {
        if (!authReady) return <AuthLoadingSkeleton />;
        return <AuthenticatedLayout><QuoteEditor /></AuthenticatedLayout>;
      }} />
      <Route path="/quotes/:id" component={() => {
        if (!authReady) return <AuthLoadingSkeleton />;
        return <AuthenticatedLayout><QuoteEditor /></AuthenticatedLayout>;
      }} />
      <Route path="/quotes" component={() => {
        if (!authReady) return <AuthLoadingSkeleton />;
        return <AuthenticatedLayout><Quotes /></AuthenticatedLayout>;
      }} />
      <Route path="/pay-items" component={() => {
        if (!authReady) return <AuthLoadingSkeleton />;
        return <AuthenticatedLayout><PayItems /></AuthenticatedLayout>;
      }} />
      <Route path="/user-management" component={() => {
        if (!authReady) return <AuthLoadingSkeleton />;
        return <AuthenticatedLayout><UserManagement /></AuthenticatedLayout>;
      }} />
      <Route path="/business-users" component={() => {
        if (!authReady) return <AuthLoadingSkeleton />;
        return <AuthenticatedLayout><BusinessUsers /></AuthenticatedLayout>;
      }} />
      <Route path="/employing-entities" component={() => {
        if (!authReady) return <AuthLoadingSkeleton />;
        return <AuthenticatedLayout><EmployingEntities /></AuthenticatedLayout>;
      }} />
      <Route path="/sdp-businesses" component={() => {
        if (!authReady) return <AuthLoadingSkeleton />;
        return <AuthenticatedLayout><SdpBusinesses /></AuthenticatedLayout>;
      }} />
      <Route path="/country-management" component={() => {
        if (!authReady) return <AuthLoadingSkeleton />;
        return <AuthenticatedLayout><CountryManagement /></AuthenticatedLayout>;
      }} />
      <Route path="/au-awards" component={() => {
        if (!authReady) return <AuthLoadingSkeleton />;
        return <AuthenticatedLayout><AuAwards /></AuthenticatedLayout>;
      }} />
      <Route path="/ai-settings" component={() => {
        if (!authReady) return <AuthLoadingSkeleton />;
        return <AuthenticatedLayout><AiSettings /></AuthenticatedLayout>;
      }} />
      <Route path="/settings" component={() => {
        if (!authReady) return <AuthLoadingSkeleton />;
        return <AuthenticatedLayout><Settings /></AuthenticatedLayout>;
      }} />
      <Route path="/security-settings" component={() => {
        if (!authReady) return <AuthLoadingSkeleton />;
        return <AuthenticatedLayout><SecuritySettings /></AuthenticatedLayout>;
      }} />
      <Route path="/business-profile" component={() => {
        if (!authReady) return <AuthLoadingSkeleton />;
        return <AuthenticatedLayout><BusinessProfile /></AuthenticatedLayout>;
      }} />
      <Route path="/team-members" component={() => {
        if (!authReady) return <AuthLoadingSkeleton />;
        return <AuthenticatedLayout><TeamMembers /></AuthenticatedLayout>;
      }} />
      <Route path="/invite-business" component={() => {
        if (!authReady) return <AuthLoadingSkeleton />;
        return <AuthenticatedLayout><InviteBusiness /></AuthenticatedLayout>;
      }} />
      <Route path="/purchase-orders" component={() => {
        if (!authReady) return <AuthLoadingSkeleton />;
        return <AuthenticatedLayout><PurchaseOrders /></AuthenticatedLayout>;
      }} />
      <Route component={NotFound} />
    </Switch>
  );
}
