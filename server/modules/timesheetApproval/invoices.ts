/**
 * Invoice factory — the side-effect layer. Every function here writes to the DB.
 *
 * Each creator is named for the invoice category it produces, takes a single
 * `InvoiceContext` object, and is idempotent: it checks whether a matching
 * invoice already exists for the same timesheet+category and bails out if so.
 * Safe to call twice — re-running approval won't double-bill.
 *
 * With `ctx.payPeriod` (the contract has a pay frequency) `saveInvoice` adds the
 * lines to the pay period's open draft instead of creating one invoice per timesheet.
 */

import { storage } from "../../storage";
import { businessEntitiesService } from "../businessEntities";
import { formatDayRange, type PayPeriod } from "@shared/payPeriods";
import { findOpenDraft, isTimesheetInvoiced, type InvoiceCoverage } from "./payPeriodPlan";
import { appendToDraft, createPayPeriodInvoice } from "./payPeriodRepository";
import type { BillingSnapshot, InvoiceLineItem } from "./types";

/** Format a Date / ISO string as `YYYY-MM-DD` for invoice descriptions. */
function fmtDate(d: any): string {
  if (!d) return "";
  const date = d instanceof Date ? d : new Date(d);
  if (isNaN(date.getTime())) return String(d);
  return date.toISOString().slice(0, 10);
}

/**
 * Describe what the SDP→Business invoice contains based on the snapshot.
 * Matches the same condition used in `computeSdpServicesContent` so the wording
 * stays in sync with the actual line items.
 */
function describeSdpInvoiceContent(snapshot: BillingSnapshot): string {
  if (snapshot.ownEntity) return "SDP platform fees (the business's own entity employs the worker).";
  const hasWorkerCost = snapshot.billingMode === "auto_invoice" && snapshot.rateType !== "annual";
  if (hasWorkerCost) return "Worker cost + SDP fees.";
  return "SDP fees.";
}

export interface InvoiceContext {
  contract: any;
  timesheet: any;
  userId: string;
  snapshot: BillingSnapshot;
  /** Pre-fetched list of all SDP invoices, shared across calls to avoid 3× round trips. */
  existingInvoices: any[];
  /** Set when the contract has a pay frequency: the pay period, and what its invoices already cover. */
  payPeriod?: PayPeriod;
  coverage?: InvoiceCoverage[];
}

/** "2026-12-07 to 2026-12-13", or the pay period's dates on a combined invoice. */
function describePeriod(ctx: InvoiceContext): string {
  if (ctx.payPeriod) return formatDayRange(ctx.payPeriod.start, ctx.payPeriod.end);
  return `${fmtDate(ctx.timesheet.periodStart)} to ${fmtDate(ctx.timesheet.periodEnd)}`;
}

function alreadyInvoiced(ctx: InvoiceContext, category: string, toBusinessId: string): boolean {
  const { timesheet, coverage, existingInvoices } = ctx;
  if (ctx.payPeriod) return isTimesheetInvoiced(coverage ?? [], timesheet.id, category);
  return existingInvoices.some((inv) =>
    inv.timesheetId === timesheet.id &&
    inv.invoiceCategory === category &&
    (category !== "sdp_services" || inv.toBusinessId === toBusinessId),
  );
}

/**
 * Writes the invoice and returns what happened, for the log. `openPurchaseOrderId` is only used
 * when a new invoice is created; a draft keeps the order it started with.
 */
async function saveInvoice(ctx: InvoiceContext, args: {
  category: "customer_billing" | "business_to_client" | "sdp_services";
  toBusinessId: string;
  currency: string;
  amount: number;
  margin?: number;
  lineItems: InvoiceLineItem[];
  openPurchaseOrderId?: () => Promise<string | null>;
  /** The columns that differ per category (parties, texts). */
  details: () => Promise<Record<string, unknown>>;
}): Promise<void> {
  const { contract, timesheet, userId, snapshot, payPeriod } = ctx;
  const { category, toBusinessId, currency, amount, lineItems } = args;
  const margin = args.margin ?? null;

  if (payPeriod) {
    const billable = amount > 0 ? lineItems : [];
    const draftId = findOpenDraft(ctx.coverage ?? [], { category, payPeriodKey: payPeriod.key, currency, toBusinessId });
    if (draftId) {
      const result = await appendToDraft({
        invoiceId: draftId, lineItems: billable, amount: billable.length > 0 ? amount : 0, margin, invoiceDate: snapshot.invoiceDate, timesheetId: timesheet.id,
      });
      if (result) {
        if (result.purchaseOrderId && result.added !== 0) {
          await storage.updatePurchaseOrderInvoicedAmount(result.purchaseOrderId, result.added);
        }
        console.log(`[invoice] Added timesheet ${timesheet.id} to ${category} draft ${draftId} (${payPeriod.key}, +${result.added.toFixed(2)})`);
        return;
      }
      // Issued a moment ago: fall through and start a new invoice.
    }
    if (billable.length === 0) {
      console.log(`[invoice] Nothing to bill on ${category} for timesheet ${timesheet.id} (${payPeriod.key})`);
      return;
    }
  }

  const purchaseOrderId = args.openPurchaseOrderId ? await args.openPurchaseOrderId() : null;
  const details = await args.details();
  const invoiceNumber = await storage.generateSdpInvoiceNumber(contract.countryId);
  const values = {
    invoiceNumber,
    invoiceDate: snapshot.invoiceDate,
    dueDate: snapshot.dueDate,
    invoiceCategory: category,
    fromCountryId: contract.countryId,
    toBusinessId,
    ...details,
    subtotal: amount.toFixed(2),
    currency,
    totalAmount: amount.toFixed(2),
    ...(margin === null ? {} : { suggestedMargin: margin.toFixed(2) }),
    status: "draft",
    createdBy: userId,
    timesheetId: payPeriod ? null : timesheet.id,
    payPeriodKey: payPeriod?.key ?? null,
    contractId: contract.id,
    workerId: contract.workerId,
    periodStart: payPeriod ? new Date(`${payPeriod.start}T00:00:00Z`) : timesheet.periodStart,
    periodEnd: payPeriod ? new Date(`${payPeriod.end}T00:00:00Z`) : timesheet.periodEnd,
    ...(args.openPurchaseOrderId ? { purchaseOrderId } : {}),
  } as any;

  if (payPeriod) {
    await createPayPeriodInvoice({ values, lineItems, timesheetId: timesheet.id });
  } else {
    const inv = await storage.createSdpInvoice(values);
    await storage.createSdpInvoiceLineItems(inv.id, lineItems);
  }
  if (purchaseOrderId) {
    await storage.updatePurchaseOrderInvoicedAmount(purchaseOrderId, amount);
  }
  console.log(`[invoice] Created ${category} invoice ${invoiceNumber} for timesheet ${timesheet.id} (total: ${amount.toFixed(2)})`);
}

/** SDP → Host Client (category: customer_billing). SDP acts as the billing entity. */
export async function createCustomerBillingInvoice(ctx: InvoiceContext): Promise<void> {
  const { contract, timesheet, snapshot } = ctx;

  if (!contract.customerBusinessId) {
    console.warn(`[invoice] Skipping customer_billing — customerBusinessId not set on contract ${contract.id}`);
    return;
  }
  if (!contract.customerCurrency) {
    console.warn(`[invoice] Skipping customer_billing — customerCurrency not set on contract ${contract.id}`);
    return;
  }
  // On a combined invoice an empty timesheet is still linked to its draft (saveInvoice).
  if (!ctx.payPeriod && snapshot.clientBillingType !== "fixed_price" && snapshot.customerBillingAmount <= 0) {
    console.warn(`[invoice] Skipping customer_billing — billable amount is 0 on contract ${contract.id}`);
    return;
  }
  if (alreadyInvoiced(ctx, "customer_billing", contract.customerBusinessId)) {
    console.log(`Customer billing invoice already exists for timesheet ${timesheet.id}, skipping`);
    return;
  }

  await saveInvoice(ctx, {
    category: "customer_billing",
    toBusinessId: contract.customerBusinessId,
    currency: snapshot.currency,
    amount: snapshot.customerBillingAmount,
    margin: snapshot.suggestedMargin,
    lineItems: snapshot.clientLineItems,
    details: async () => {
      const hostClient = await storage.getBusinessById(contract.customerBusinessId);
      const sdpCountry = await storage.getCountryById(contract.countryId);
      const hostName = hostClient?.name || "Host Client";
      const sdpName = sdpCountry?.companyName || `SDP ${sdpCountry?.name || "Entity"}`;
      return {
        fromBusinessId: contract.businessId,
        serviceType: `Customer Billing - ${contract.employmentType}`,
        description:
          `Invoice from ${sdpName} to ${hostName}. Payable by: ${hostName}. SDP acts as billing agent. ` +
          `Period: ${describePeriod(ctx)}`,
      };
    },
  });
}

/** Business → Host Client (category: business_to_client). The business invoices the client directly. */
export async function createBusinessToClientInvoice(ctx: InvoiceContext): Promise<void> {
  const { contract, timesheet, snapshot } = ctx;

  if (!contract.customerBusinessId) {
    console.warn(`[invoice] Skipping business_to_client — customerBusinessId not set on contract ${contract.id}`);
    return;
  }
  if (!ctx.payPeriod && snapshot.clientBillingType !== "fixed_price" && snapshot.customerBillingAmount <= 0) {
    console.warn(`[invoice] Skipping business_to_client — billable amount is 0 on contract ${contract.id}`);
    return;
  }
  if (alreadyInvoiced(ctx, "business_to_client", contract.customerBusinessId)) {
    console.log(`B2C invoice already exists for timesheet ${timesheet.id}, skipping`);
    return;
  }

  await saveInvoice(ctx, {
    category: "business_to_client",
    toBusinessId: contract.customerBusinessId,
    currency: snapshot.currency,
    amount: snapshot.customerBillingAmount,
    lineItems: snapshot.clientLineItems,
    details: async () => {
      const fromBiz = await storage.getBusinessById(contract.businessId);
      const toHostClient = await storage.getBusinessById(contract.customerBusinessId);
      // Own entity (SaaS): the invoice is raised by the business's legal entity.
      const ownEntity = snapshot.ownEntity && contract.businessEntityId
        ? await businessEntitiesService.getEntityById(contract.businessEntityId)
        : undefined;
      const fromName = ownEntity?.legalName || fromBiz?.name || "Business";
      const toName = toHostClient?.name || "Host Client";
      return {
        fromBusinessId: contract.businessId,
        fromBusinessEntityId: ownEntity?.id ?? null,
        serviceType: `Business Billing - ${contract.employmentType}`,
        description:
          `Invoice from ${fromName} to ${toName}. Payable by: ${toName}. ` +
          `Period: ${describePeriod(ctx)}`,
      };
    },
  });
}

/** SDP → Business (category: sdp_services). Worker cost + SDP fees, billed to the employing business. */
export async function createSdpServicesInvoice(ctx: InvoiceContext): Promise<void> {
  const { contract, timesheet, snapshot } = ctx;

  if (alreadyInvoiced(ctx, "sdp_services", contract.businessId)) {
    console.log(`SDP service invoice already exists for timesheet ${timesheet.id}, skipping`);
    return;
  }

  await saveInvoice(ctx, {
    category: "sdp_services",
    toBusinessId: contract.businessId,
    currency: contract.currency,
    amount: snapshot.sdpInvoiceTotal,
    lineItems: snapshot.sdpBillingLineItems,
    openPurchaseOrderId: async () => {
      const contractPOs = await storage.getPurchaseOrdersByContract(contract.id);
      return contractPOs.find((p: any) => p.status === "open")?.id ?? null;
    },
    details: async () => {
      const business = await storage.getBusinessById(contract.businessId);
      const sdpCountry = await storage.getCountryById(contract.countryId);
      const businessName = business?.name || "Business";
      const sdpName = sdpCountry?.companyName || `SDP ${sdpCountry?.name || "Entity"}`;
      return {
        serviceType: `Employment Services - ${contract.employmentType}`,
        description:
          `Invoice from ${sdpName} to ${businessName}. Payable by: ${businessName}. ` +
          `${describeSdpInvoiceContent(snapshot)} Period: ${describePeriod(ctx)}`,
      };
    },
  });
}
