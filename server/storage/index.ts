/**
 * Database access. `storage` joins the functions of the files in this folder,
 * one file per area. Add a query to the file of its area; it is then available
 * as `storage.<name>`. Newer modules keep their own queries in repository.ts.
 */
import * as users from "./users";
import * as accounts from "./accounts";
import * as invitations from "./invitations";
import * as businesses from "./businesses";
import * as countries from "./countries";
import * as workers from "./workers";
import * as roleTitles from "./roleTitles";
import * as contracts from "./contracts";
import * as contractSigning from "./contractSigning";
import * as contractLines from "./contractLines";
import * as contractTemplates from "./contractTemplates";
import * as contractDocuments from "./contractDocuments";
import * as payItems from "./payItems";
import * as purchaseOrders from "./purchaseOrders";
import * as timesheets from "./timesheets";
import * as leaveRequests from "./leaveRequests";
import * as payslips from "./payslips";
import * as invoices from "./invoices";
import * as sdpInvoices from "./sdpInvoices";
import * as marginPayments from "./marginPayments";
import * as reports from "./reports";
import * as emailTemplates from "./emailTemplates";

export const storage = {
  ...users,
  ...accounts,
  ...invitations,
  ...businesses,
  ...countries,
  ...workers,
  ...roleTitles,
  ...contracts,
  ...contractSigning,
  ...contractLines,
  ...contractTemplates,
  ...contractDocuments,
  ...payItems,
  ...purchaseOrders,
  ...timesheets,
  ...leaveRequests,
  ...payslips,
  ...invoices,
  ...sdpInvoices,
  ...marginPayments,
  ...reports,
  ...emailTemplates,
};
