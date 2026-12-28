/**
 * Registers every API route. Each module owns its URLs and access checks in its
 * routes.ts. Express uses the first match, so the order below matters where two
 * paths overlap; tests/route-inventory.test.ts fails if a route changes.
 */
import type { Express } from "express";
import { createServer, type Server } from "http";
import { sendError } from "../lib/result";
import { jwtAuthMiddleware as auth } from "../middleware/jwtAuth";
import { sdpAdmins, sdpStaff } from "../middleware/sdpRoles";
import { registerAiContractRoutes } from "../modules/ai";
import { registerAiAdminSettingsRoutes } from "../modules/ai/adminSettings";
import { registerAiCountryIntelRoutes } from "../modules/ai/countryIntel";
import { registerAiRoleSuggestRoutes } from "../modules/ai/roleSuggest";
import { registerAiSearchRoutes } from "../modules/ai/search";
import { registerAuAwardsRoutes } from "../modules/auAwards";
import { registerPasswordRoutes } from "../modules/auth/password/routes";
import { registerRegistrationRoutes } from "../modules/auth/registration/routes";
import { registerAuthRoutes } from "../modules/auth/routes";
import { registerTwoFactorRoutes } from "../modules/auth/twoFactor/routes";
import { registerBenefitRoutes } from "../modules/benefits/routes";
import { registerBillingTermsRoutes } from "../modules/billingTerms";
import { registerBusinessEntitiesRoutes } from "../modules/businessEntities";
import { registerBusinessInvitationRoutes } from "../modules/businessInvitations/routes";
import { registerBusinessProfileRoutes } from "../modules/businessProfile";
import { registerBusinessUserRoutes } from "../modules/businessUsers/routes";
import { registerBusinessRoutes } from "../modules/businesses/routes";
import { registerClientInvoiceRoutes } from "../modules/clientInvoices/routes";
import { registerContactRoutes } from "../modules/contact/routes";
import { registerContractLifecycleRoutes } from "../modules/contractLifecycle";
import { registerContractTemplateRoutes } from "../modules/contractTemplates/routes";
import { registerContractsRoutes } from "../modules/contracts";
import { registerContractLineRoutes } from "../modules/contracts/lines/routes";
import { registerContractSigningRoutes } from "../modules/contracts/signing/routes";
import { registerCountryDocumentRoutes } from "../modules/countries/documents/routes";
import { registerCountryPartyRoutes } from "../modules/countries/parties/routes";
import { registerCountryRoutes } from "../modules/countries/routes";
import { registerCountryCostsRoutes } from "../modules/countryCosts";
import { registerDashboardRoutes } from "../modules/dashboard";
import { registerDiagnosticsRoutes } from "../modules/diagnostics/routes";
import { registerEmailTemplateRoutes } from "../modules/emailTemplates/routes";
import { registerDevUploadRoutes } from "../modules/files/devUploads";
import { registerFileRoutes } from "../modules/files/routes";
import { registerFxRoutes } from "../modules/fx";
import { registerLeaveRequestRoutes } from "../modules/leaveRequests/routes";
import { registerMarginPaymentRoutes } from "../modules/marginPayments/routes";
import { registerPayInterpretationRoutes } from "../modules/payInterpretation";
import { registerPayItemRoutes } from "../modules/payItems/routes";
import { registerPayslipRoutes } from "../modules/payslips/routes";
import { registerProfileRoutes } from "../modules/profile/routes";
import { registerPurchaseOrderRoutes } from "../modules/purchaseOrders/routes";
import { registerQuotesRoutes } from "../modules/quotes";
import { registerReportRoutes } from "../modules/reports/routes";
import { registerRoleTitleRoutes } from "../modules/roleTitles/routes";
import { registerSdpInvoicePaymentRoutes } from "../modules/sdpInvoices/payments/routes";
import { registerSdpInvoiceRoutes } from "../modules/sdpInvoices/routes";
import { registerSdpUserRoutes } from "../modules/sdpUsers/routes";
import { registerTimesheetApprovalRoutes } from "../modules/timesheetApproval";
import { registerTimesheetRoutes } from "../modules/timesheets";
import { registerTimesheetAttachmentRoutes } from "../modules/timesheets/attachments/routes";
import { registerTimesheetExpenseRoutes } from "../modules/timesheets/expenses/routes";
import { registerWorkerInvoiceRoutes } from "../modules/workerInvoices/routes";
import { registerWorkforceRoutes } from "../modules/workforce";

export async function registerRoutes(app: Express): Promise<Server> {
  // Platform
  registerDevUploadRoutes(app);
  registerDiagnosticsRoutes(app, auth);
  registerFileRoutes(app, auth);
  registerContactRoutes(app, auth);
  registerEmailTemplateRoutes(app, auth);
  registerDashboardRoutes(app, auth);
  registerReportRoutes(app, auth);
  registerFxRoutes(app, auth, sdpStaff);
  registerBenefitRoutes(app, auth);

  // Accounts
  registerAuthRoutes(app, auth);
  registerTwoFactorRoutes(app, auth);
  registerRegistrationRoutes(app, auth);
  registerPasswordRoutes(app, auth);
  registerProfileRoutes(app, auth);
  registerSdpUserRoutes(app, auth);
  registerBusinessUserRoutes(app, auth);
  registerBusinessInvitationRoutes(app, auth);

  // Businesses and countries
  registerBusinessRoutes(app, auth);
  registerBusinessProfileRoutes(app, auth);
  registerBusinessEntitiesRoutes(app, auth);
  registerCountryRoutes(app, auth);
  registerCountryPartyRoutes(app, auth);
  registerCountryDocumentRoutes(app, auth);
  registerCountryCostsRoutes(app, auth, sdpStaff, sdpAdmins);

  // Workers and contracts
  registerWorkforceRoutes(app, auth);
  registerRoleTitleRoutes(app, auth);
  registerPayItemRoutes(app, auth);
  registerContractTemplateRoutes(app, auth);
  registerContractSigningRoutes(app, auth); // before contracts: /contracts/sign/:token
  registerContractsRoutes(app, auth);
  registerContractLineRoutes(app, auth);
  registerContractLifecycleRoutes(app, auth);
  registerBillingTermsRoutes(app, auth, sdpAdmins);
  registerPurchaseOrderRoutes(app, auth);
  registerQuotesRoutes(app, auth, sdpStaff, sdpAdmins);

  // Time, leave and pay
  registerTimesheetRoutes(app, auth);
  registerTimesheetAttachmentRoutes(app, auth);
  registerTimesheetExpenseRoutes(app, auth);
  registerTimesheetApprovalRoutes(app, auth);
  registerLeaveRequestRoutes(app, auth);
  registerPayslipRoutes(app, auth);
  registerAuAwardsRoutes(app, auth, sdpStaff, sdpAdmins);
  registerPayInterpretationRoutes(app, auth);

  // Invoices
  registerWorkerInvoiceRoutes(app, auth);
  registerSdpInvoiceRoutes(app, auth);
  registerSdpInvoicePaymentRoutes(app, auth);
  registerClientInvoiceRoutes(app, auth);
  registerMarginPaymentRoutes(app, auth);

  // AI features: each answers 404 while its flag is off
  registerAiContractRoutes(app, auth);
  registerAiSearchRoutes(app, auth);
  registerAiCountryIntelRoutes(app, auth);
  registerAiRoleSuggestRoutes(app, auth);
  registerAiAdminSettingsRoutes(app, auth, sdpAdmins);

  // An unknown API path answers JSON, not the client's HTML page.
  app.use('/api', (_req, res) => sendError(res, 404, { message: "Not found" }));

  const httpServer = createServer(app);
  return httpServer;
}
