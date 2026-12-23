/**
 * Read-only tools for AI search.
 *
 * Every tool wraps an already-authorized data source and runs under the
 * CALLER's identity. There is deliberately no write tool; the AI cannot
 * mutate anything.
 *
 * Non-modular endpoints (invoices, leave requests, businesses) are wrapped
 * with in-memory filtering — cheap for typical tenants; a `TODO: modularise`
 * marker is left where they should later gain proper repository filters.
 */

import { createHash } from "crypto";
import type { ChatCompletionTool } from "openai/resources/chat/completions";
import { storage } from "../../../storage";
import { filterBusinessesForSdp, sdpCanAccessAny } from "../../../lib/agentScope";
import { listWorkers } from "../../workforce";
import { listContracts } from "../../contracts";
import { listTimesheets } from "../../timesheets";
import { getPrimer, listPrimersForRole } from "./primerRegistry";
import { normaliseContractStatus } from "@shared/contractHelpers";
import { computeCostBreakdown, costItemsFor } from "@shared/countryCosts";
import { buildCountryEmploymentContext } from "../countryEmploymentContext";
import type { AuthUser, CallerRole, ToolCallRecord } from "./types";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const TOOL_DEFINITIONS: ChatCompletionTool[] = [
  {
    type: "function",
    function: {
      name: "listWorkers",
      description:
        "List workers visible to the caller with structured filters. Business users are auto-scoped to their business + host clients; SDP admins see all.",
      parameters: {
        type: "object",
        additionalProperties: false,
        properties: {
          search: { type: "string", description: "Name fragment" },
          countryId: { type: "string" },
          workerType: { type: "string", description: "e.g. 'contractor' | 'permanent'" },
          businessId: { type: "string", description: "Restrict to a specific business (admin scope only)" },
          sortBy: { type: "string", enum: ["name", "country", "type", "business", "created"] },
          limit: { type: "number", description: "1-50, default 10" },
        },
      },
    },
  },
  {
    type: "function",
    function: {
      name: "listContracts",
      description:
        "List contracts with filters. search also matches the contract's snapshot client name. Extra derived filters: expiringBeforeDate / expiringAfterDate (ISO date) — applied in-memory to endDate.",
      parameters: {
        type: "object",
        additionalProperties: false,
        properties: {
          search: { type: "string" },
          status: { type: "string" },
          businessId: { type: "string" },
          hostClientId: { type: "string", description: "Restrict to contracts where this business is the host client being billed. Resolve via searchBusinesses first." },
          countryId: { type: "string" },
          sortBy: { type: "string", enum: ["worker", "role", "country", "status", "date"] },
          expiringBeforeDate: { type: "string", description: "YYYY-MM-DD; contracts whose endDate is on/before this date" },
          expiringAfterDate: { type: "string", description: "YYYY-MM-DD; contracts whose endDate is on/after this date" },
          limit: { type: "number", description: "1-50, default 10" },
        },
      },
    },
  },
  {
    type: "function",
    function: {
      name: "listTimesheets",
      description:
        "List timesheets. Returns statusCounts alongside the page slice so counts can be answered without a second call.",
      parameters: {
        type: "object",
        additionalProperties: false,
        properties: {
          search: { type: "string" },
          status: { type: "string", enum: ["draft", "submitted", "approved", "rejected"] },
          businessId: { type: "string" },
          countryId: { type: "string" },
          hostClientName: { type: "string" },
          sortBy: { type: "string", enum: ["recent", "period_end", "period_start", "status", "submitted", "worker"] },
          limit: { type: "number", description: "1-50, default 10" },
        },
      },
    },
  },
  {
    type: "function",
    function: {
      name: "listInvoices",
      description:
        "List invoices visible to the caller. Filters applied in-memory after fetch: category, status, businessId, hostClientId, contractId, ageMinDays / ageMaxDays (days since invoice date, using today's date).",
      parameters: {
        type: "object",
        additionalProperties: false,
        properties: {
          category: { type: "string", enum: ["sdp_services", "customer_billing", "business_to_client"] },
          status: { type: "string" },
          businessId: { type: "string" },
          hostClientId: { type: "string" },
          contractId: { type: "string" },
          ageMinDays: { type: "number" },
          ageMaxDays: { type: "number" },
          limit: { type: "number", description: "1-50, default 10" },
        },
      },
    },
  },
  {
    type: "function",
    function: {
      name: "listLeaveRequests",
      description:
        "List leave requests visible to the caller. Filters in-memory: status, businessId, workerId, dateFrom, dateTo.",
      parameters: {
        type: "object",
        additionalProperties: false,
        properties: {
          status: { type: "string", enum: ["pending", "approved", "rejected"] },
          businessId: { type: "string" },
          workerId: { type: "string" },
          dateFrom: { type: "string", description: "YYYY-MM-DD" },
          dateTo: { type: "string", description: "YYYY-MM-DD" },
          limit: { type: "number", description: "1-50, default 10" },
        },
      },
    },
  },
  {
    type: "function",
    function: {
      name: "listBusinesses",
      description:
        "List businesses visible to the caller. Kind: 'customer' (isRegistered=true), 'host_client' (isRegistered=false), 'sdp_owned' (SDP employer-of-record row, admins only). With no kind filter the result blends registered businesses AND host clients — use that blended total when the user asks how many businesses/clients they have.",
      parameters: {
        type: "object",
        additionalProperties: false,
        properties: {
          search: { type: "string" },
          kind: { type: "string", enum: ["customer", "host_client", "sdp_owned"] },
          countryId: { type: "string", description: "Country id — matches the business's accessible countries; host clients inherit their parent's." },
          limit: { type: "number", description: "1-50, default 10" },
        },
      },
    },
  },
  {
    type: "function",
    function: {
      name: "searchWorkers",
      description:
        "Fuzzy worker lookup. Use this to resolve a person's name to a workerId BEFORE calling listContracts / listTimesheets / listInvoices with a workerId filter.",
      parameters: {
        type: "object",
        additionalProperties: false,
        properties: {
          query: { type: "string" },
          limit: { type: "number", description: "1-10, default 5" },
        },
        required: ["query"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "searchBusinesses",
      description:
        "Fuzzy business lookup across BOTH registered businesses and host clients (unregistered billing-only client records) by default. Use to resolve any business/client name to an id BEFORE list tools that take businessId / hostClientId. Rows include kind ('customer' | 'host_client' | 'sdp_owned'), address, and parentBusinessName (the business a host client belongs to). Pass kind only when the user explicitly wants one type.",
      parameters: {
        type: "object",
        additionalProperties: false,
        properties: {
          query: { type: "string" },
          kind: { type: "string", enum: ["customer", "host_client", "sdp_owned"] },
          limit: { type: "number" },
        },
        required: ["query"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "listPrimers",
      description:
        "List platform how-to primers available to the caller. Call FIRST for any 'how do I…' / 'what is…' / 'difference between…' question, then getPrimer for the specific slug(s).",
      parameters: {
        type: "object",
        additionalProperties: false,
        properties: {
          topic: { type: "string", description: "Optional keyword to narrow the index" },
        },
      },
    },
  },
  {
    type: "function",
    function: {
      name: "getPrimer",
      description:
        "Read the body of a primer by slug. Slug MUST be one returned by listPrimers this session; do not invent slugs.",
      parameters: {
        type: "object",
        additionalProperties: false,
        properties: {
          slug: { type: "string" },
        },
        required: ["slug"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "getCountryEmploymentRules",
      description:
        "MANDATORY first call for any question about pay, tax, statutory contributions, on-costs, minimum wage, working hours, notice periods, contractor rules, or hiring practices in a named country. Returns the country's statutory / employer cost items from SDP's Cost Settings (country-wide and per state, each with a description and the engagement categories it applies to), the available states, currency, and a narrative summary of the local employment regime. Numbers in your answer MUST come from this call — never from memory.",
      parameters: {
        type: "object",
        additionalProperties: false,
        properties: {
          country: {
            type: "string",
            description:
              "Country name or ISO-2 code (e.g. 'Australia', 'AU', 'India', 'IN'). Common aliases accepted ('United States' → USA, 'United Kingdom' → UK).",
          },
          jurisdiction: {
            type: "string",
            description:
              "Optional state / province name to include that state's items (e.g. 'California', 'New South Wales'). Applies only where SDP has state items defined.",
          },
        },
        required: ["country"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "estimateEmploymentCost",
      description:
        "Deterministic cost estimator — runs the same math as the Quotes page and the /resources calculator over SDP's Cost Settings items. Use when the user asks 'what would it cost to hire X for $Y in <country>?' or 'employer on-cost for $Y in <country>'. Chain AFTER getCountryEmploymentRules if the country has state items the user should choose from.",
      parameters: {
        type: "object",
        additionalProperties: false,
        properties: {
          country: { type: "string", description: "Country name or ISO-2 code" },
          employmentType: { type: "string", enum: ["Employee", "Contractor"], description: "Default: Employee" },
          annualSalary: { type: "number", description: "Base annual salary in the country's local currency" },
          jurisdiction: { type: "string", description: "Optional state / province — same names as getCountryEmploymentRules" },
        },
        required: ["country", "annualSalary"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "summariseNumbers",
      description:
        "Deterministic aggregation over rows returned by another tool this turn. Use for ANY numeric answer ('how much did I bill Acme last quarter?'). NEVER quote a number from memory.",
      parameters: {
        type: "object",
        additionalProperties: false,
        properties: {
          rows: { type: "array", description: "Array of objects to aggregate (usually the items array from listInvoices / listTimesheets)" },
          sumField: { type: "string", description: "Property name whose numeric values to sum, e.g. 'amount'" },
          groupBy: { type: "string", description: "Optional property to group by, e.g. 'currency' or 'status'" },
        },
        required: ["rows", "sumField"],
      },
    },
  },
];

export interface ToolContext {
  user: AuthUser;
  role: CallerRole;
  businessId?: string;
  workerId?: string;
}

interface ToolExecutionResult {
  result: unknown;
  record: ToolCallRecord;
}

function hashResult(value: unknown): string {
  return createHash("sha256").update(JSON.stringify(value ?? null)).digest("hex").slice(0, 16);
}

function record(tool: string, args: Record<string, any>, result: unknown): ToolCallRecord {
  return { tool, args, resultHash: hashResult(result) };
}

function clampLimit(raw: unknown, def = 10, max = 50): number {
  const n = Number(raw);
  if (!Number.isFinite(n)) return def;
  return Math.min(max, Math.max(1, Math.floor(n)));
}

function toWorkerRow(w: any) {
  return {
    entity: "worker" as const,
    id: w.id,
    name: `${w.firstName ?? ""} ${w.lastName ?? ""}`.trim(),
    email: w.email,
    workerType: w.workerType,
    countryCode: w.country?.code,
    countryName: w.country?.name ?? null,
    businessName: w.business?.name,
  };
}

function toContractRow(c: any) {
  return {
    entity: "contract" as const,
    id: c.id,
    contractName: c.contractName ?? null,
    status: normaliseContractStatus(c.status),
    derivedStatus: c.derivedStatus ?? null,
    workerName: c.worker ? `${c.worker.firstName ?? ""} ${c.worker.lastName ?? ""}`.trim() : null,
    businessName: c.business?.name ?? null,
    hostClientName: c.customerBusiness?.name ?? null,
    countryCode: c.country?.code ?? null,
    startDate: c.startDate,
    endDate: c.endDate,
    rateType: c.rateType,
    rate: c.rate,
    currency: c.currency,
  };
}

function toTimesheetRow(t: any) {
  return {
    entity: "timesheet" as const,
    id: t.id,
    status: t.status,
    periodStart: t.periodStart,
    periodEnd: t.periodEnd,
    totalHours: t.totalHours,
    totalDays: t.totalDays,
    workerName: t.worker ? `${t.worker.firstName ?? ""} ${t.worker.lastName ?? ""}`.trim() : null,
    businessName: t.business?.name ?? null,
    contractName: t.contractName ?? null,
  };
}

function toInvoiceRow(i: any) {
  return {
    entity: "invoice" as const,
    id: i.id,
    invoiceNumber: i.invoiceNumber ?? null,
    category: i.category ?? null,
    status: i.status,
    amount: i.amount ?? null,
    currency: i.currency ?? null,
    invoiceDate: i.invoiceDate ?? null,
    dueDate: i.dueDate ?? null,
    businessName: i.business?.name ?? null,
    contractorName: i.contractor
      ? `${i.contractor.firstName ?? ""} ${i.contractor.lastName ?? ""}`.trim()
      : null,
    contractId: i.contractId ?? null,
  };
}

function toLeaveRow(l: any) {
  return {
    entity: "leaveRequest" as const,
    id: l.id,
    status: l.status,
    leaveType: l.leaveType ?? null,
    startDate: l.startDate,
    endDate: l.endDate,
    workerName: l.worker ? `${l.worker.firstName ?? ""} ${l.worker.lastName ?? ""}`.trim() : null,
    businessName: l.business?.name ?? null,
  };
}

function toBusinessRow(b: any, nameById?: Map<string, string>) {
  const kind = b.isSdpOwned
    ? "sdp_owned"
    : b.isRegistered === false
      ? "host_client"
      : "customer";
  return {
    entity: "business" as const,
    id: b.id,
    name: b.name,
    kind,
    isRegistered: b.isRegistered !== false,
    address: b.address ?? null,
    contactEmail: b.contactEmail ?? null,
    parentBusinessId: b.parentBusinessId ?? null,
    parentBusinessName: b.parentBusinessId ? (nameById?.get(b.parentBusinessId) ?? null) : null,
  };
}

function ageInDays(dateLike: unknown, today: Date): number | null {
  if (!dateLike) return null;
  const d = new Date(dateLike as any);
  if (!Number.isFinite(d.getTime())) return null;
  return Math.floor((today.getTime() - d.getTime()) / (24 * 60 * 60 * 1000));
}

function toIsoDate(v: unknown): Date | null {
  if (!v || typeof v !== "string") return null;
  const d = new Date(v);
  if (!Number.isFinite(d.getTime())) return null;
  return d;
}

export async function runTool(
  name: string,
  rawArgs: unknown,
  ctx: ToolContext,
): Promise<ToolExecutionResult> {
  const args = (rawArgs && typeof rawArgs === "object") ? (rawArgs as Record<string, any>) : {};

  if (!ctx.user?.id) {
    const payload = { error: "unauthenticated" };
    return { result: payload, record: record(name, args, payload) };
  }

  const authUser = {
    id: ctx.user.id,
    userType: ctx.user.userType,
    activeRole: ctx.user.activeRole,
    availableRoles: ctx.user.availableRoles,
    sdpRole: ctx.user.sdpRole,
    accessibleBusinessIds: ctx.user.accessibleBusinessIds,
  };

  switch (name) {
    case "listWorkers": {
      const limit = clampLimit(args.limit);
      const result = await listWorkers(authUser, {
        page: 1,
        pageSize: limit,
        search: args.search ? String(args.search) : undefined,
        countryId: args.countryId ? String(args.countryId) : undefined,
        workerType: args.workerType ? String(args.workerType) : undefined,
        businessId: args.businessId && UUID_RE.test(String(args.businessId)) ? String(args.businessId) : undefined,
        sortBy: (["name", "country", "type", "business", "created"].includes(args.sortBy) ? args.sortBy : "name") as any,
      });
      const items = result.ok ? result.data.items.map(toWorkerRow) : [];
      const payload = { items, total: result.ok ? result.data.total : 0 };
      return { result: payload, record: record(name, args, payload) };
    }

    case "listContracts": {
      const limit = clampLimit(args.limit);
      const result = await listContracts(authUser, {
        page: 1,
        pageSize: limit,
        search: args.search ? String(args.search) : undefined,
        status: args.status ? String(args.status) : undefined,
        businessId: args.businessId && UUID_RE.test(String(args.businessId)) ? String(args.businessId) : undefined,
        hostClientId: args.hostClientId && UUID_RE.test(String(args.hostClientId)) ? String(args.hostClientId) : undefined,
        countryId: args.countryId ? String(args.countryId) : undefined,
        sortBy: (["worker", "role", "country", "status", "date"].includes(args.sortBy) ? args.sortBy : "date") as any,
      });
      let items = result.ok ? result.data.items : [];
      const expiringBefore = toIsoDate(args.expiringBeforeDate);
      const expiringAfter = toIsoDate(args.expiringAfterDate);
      if (expiringBefore || expiringAfter) {
        items = items.filter((c: any) => {
          const end = toIsoDate(c.endDate);
          if (!end) return false;
          if (expiringBefore && end.getTime() > expiringBefore.getTime()) return false;
          if (expiringAfter && end.getTime() < expiringAfter.getTime()) return false;
          return true;
        });
      }
      const payload = { items: items.map(toContractRow), total: items.length };
      return { result: payload, record: record(name, args, payload) };
    }

    case "listTimesheets": {
      const limit = clampLimit(args.limit);
      const result = await listTimesheets(authUser, {
        page: 1,
        pageSize: limit,
        search: args.search ? String(args.search) : undefined,
        status: args.status ? String(args.status) : undefined,
        businessId: args.businessId && UUID_RE.test(String(args.businessId)) ? String(args.businessId) : undefined,
        countryId: args.countryId ? String(args.countryId) : undefined,
        hostClientName: args.hostClientName ? String(args.hostClientName) : undefined,
        sortBy: (["recent", "period_end", "period_start", "status", "submitted", "worker"].includes(args.sortBy)
          ? args.sortBy
          : "recent") as any,
      });
      const items = result.ok ? result.data.items.map(toTimesheetRow) : [];
      const statusCounts = result.ok ? result.data.statusCounts : undefined;
      const payload = { items, total: result.ok ? result.data.total : 0, statusCounts };
      return { result: payload, record: record(name, args, payload) };
    }

    case "listInvoices": {
      // TODO: modularise /api/invoices — this wrapper filters after fetch.
      const limit = clampLimit(args.limit);
      let invoices: any[] = [];
      if (ctx.role === "sdp_internal") {
        invoices = (await storage.getAllInvoices().catch(() => [])).filter((i: any) => sdpCanAccessAny(ctx.user, i.businessId));
      } else if (ctx.role === "business_user" && ctx.businessId) {
        invoices = await storage.getInvoicesByBusiness(ctx.businessId).catch(() => []);
      } else if (ctx.role === "worker" && ctx.workerId) {
        invoices = await storage.getInvoicesByContractor(ctx.workerId).catch(() => []);
      }
      const today = new Date();
      const category = args.category ? String(args.category) : undefined;
      const status = args.status ? String(args.status) : undefined;
      const businessId = args.businessId && UUID_RE.test(String(args.businessId)) ? String(args.businessId) : undefined;
      const hostClientId = args.hostClientId && UUID_RE.test(String(args.hostClientId)) ? String(args.hostClientId) : undefined;
      const contractId = args.contractId && UUID_RE.test(String(args.contractId)) ? String(args.contractId) : undefined;
      const ageMin = Number.isFinite(Number(args.ageMinDays)) ? Number(args.ageMinDays) : undefined;
      const ageMax = Number.isFinite(Number(args.ageMaxDays)) ? Number(args.ageMaxDays) : undefined;
      const filtered = invoices.filter((i: any) => {
        if (category && i.category !== category) return false;
        if (status && i.status !== status) return false;
        if (businessId && i.businessId !== businessId) return false;
        if (hostClientId && i.hostClientId !== hostClientId && i.customerBusinessId !== hostClientId) return false;
        if (contractId && i.contractId !== contractId) return false;
        if (ageMin !== undefined || ageMax !== undefined) {
          const age = ageInDays(i.invoiceDate, today);
          if (age === null) return false;
          if (ageMin !== undefined && age < ageMin) return false;
          if (ageMax !== undefined && age > ageMax) return false;
        }
        return true;
      });
      const items = filtered.slice(0, limit).map(toInvoiceRow);
      // Sum by currency for quick numeric context.
      const sumByCurrency: Record<string, number> = {};
      for (const i of filtered) {
        const cur = String(i.currency ?? "").toUpperCase() || "?";
        const amt = Number(i.amount ?? 0);
        if (!Number.isFinite(amt)) continue;
        sumByCurrency[cur] = (sumByCurrency[cur] ?? 0) + amt;
      }
      const payload = { items, total: filtered.length, sumByCurrency };
      return { result: payload, record: record(name, args, payload) };
    }

    case "listLeaveRequests": {
      // TODO: modularise /api/leave-requests — this wrapper filters after fetch.
      const limit = clampLimit(args.limit);
      let rows: any[] = [];
      if (ctx.role === "sdp_internal") {
        rows = (await storage.getAllLeaveRequests().catch(() => [])).filter((l: any) => sdpCanAccessAny(ctx.user, l.businessId));
      } else if (ctx.role === "business_user" && ctx.businessId) {
        const [own, hosted] = await Promise.all([
          storage.getLeaveRequestsByBusiness(ctx.businessId).catch(() => []),
          storage.getLeaveRequestsForHostClient(ctx.businessId).catch(() => []),
        ]);
        const seen = new Set<string>();
        rows = [...own, ...hosted].filter((r: any) => (seen.has(r.id) ? false : (seen.add(r.id), true)));
      } else if (ctx.role === "worker" && ctx.workerId) {
        rows = await storage.getLeaveRequestsByWorker(ctx.workerId).catch(() => []);
      }
      const status = args.status ? String(args.status) : undefined;
      const businessId = args.businessId && UUID_RE.test(String(args.businessId)) ? String(args.businessId) : undefined;
      const workerId = args.workerId && UUID_RE.test(String(args.workerId)) ? String(args.workerId) : undefined;
      const dateFrom = toIsoDate(args.dateFrom);
      const dateTo = toIsoDate(args.dateTo);
      const filtered = rows.filter((l: any) => {
        if (status && l.status !== status) return false;
        if (businessId && l.businessId !== businessId) return false;
        if (workerId && l.workerId !== workerId) return false;
        if (dateFrom) {
          const s = toIsoDate(l.startDate);
          if (!s || s.getTime() < dateFrom.getTime()) return false;
        }
        if (dateTo) {
          const e = toIsoDate(l.endDate);
          if (!e || e.getTime() > dateTo.getTime()) return false;
        }
        return true;
      });
      const items = filtered.slice(0, limit).map(toLeaveRow);
      const payload = { items, total: filtered.length };
      return { result: payload, record: record(name, args, payload) };
    }

    case "listBusinesses": {
      // TODO: modularise /api/businesses.
      const limit = clampLimit(args.limit);
      let candidates: any[] = [];
      if (ctx.role === "sdp_internal") {
        candidates = filterBusinessesForSdp(ctx.user, await storage.getBusinesses().catch(() => []));
      } else if (ctx.role === "business_user" && ctx.businessId) {
        const [own, hosted] = await Promise.all([
          storage.getBusinessesForUser(ctx.user.id).catch(() => []),
          storage.getHostClientsForBusiness(ctx.businessId).catch(() => []),
        ]);
        const seen = new Set<string>();
        candidates = [...own, ...hosted].filter((b: any) => (seen.has(b.id) ? false : (seen.add(b.id), true)));
      } else {
        candidates = [];
      }
      const kind = args.kind ? String(args.kind) : undefined;
      const q = args.search ? String(args.search).toLowerCase() : undefined;
      const countryId = args.countryId && UUID_RE.test(String(args.countryId)) ? String(args.countryId) : undefined;
      const byId = new Map<string, any>(candidates.map((b: any) => [b.id, b]));
      const nameById = new Map<string, string>(candidates.map((b: any) => [b.id, b.name]));
      const filtered = candidates.filter((b: any) => {
        // Hide SDP-owned unless explicitly asked for by an admin.
        if (b.isSdpOwned && kind !== "sdp_owned") return false;
        if (kind === "customer" && b.isRegistered === false) return false;
        if (kind === "host_client" && b.isRegistered !== false) return false;
        if (kind === "sdp_owned" && !b.isSdpOwned) return false;
        if (countryId) {
          // Businesses carry accessibleCountries (country ids); host clients
          // usually have none and inherit their parent business's.
          const own = Array.isArray(b.accessibleCountries) && b.accessibleCountries.includes(countryId);
          const parent = b.isRegistered === false && b.parentBusinessId ? byId.get(b.parentBusinessId) : undefined;
          const viaParent = Array.isArray(parent?.accessibleCountries) && parent.accessibleCountries.includes(countryId);
          if (!own && !viaParent) return false;
        }
        if (q && !(b.name ?? "").toLowerCase().includes(q)) return false;
        return true;
      });
      const items = filtered.slice(0, limit).map((b: any) => toBusinessRow(b, nameById));
      const payload = { items, total: filtered.length };
      return { result: payload, record: record(name, args, payload) };
    }

    case "searchWorkers": {
      const q = String(args.query ?? "").trim();
      const limit = Math.min(10, Math.max(1, Number(args.limit) || 5));
      const result = await listWorkers(authUser, {
        page: 1,
        pageSize: limit,
        search: q,
        sortBy: "name",
      });
      const items = (result.ok ? result.data.items : []).map((w: any) => ({
        id: w.id,
        name: `${w.firstName ?? ""} ${w.lastName ?? ""}`.trim(),
        email: w.email,
        workerType: w.workerType,
        businessId: w.businessId,
        businessName: w.business?.name,
        countryCode: w.country?.code,
        countryName: w.country?.name,
      }));
      const nameOf = (r: any) => r.name.toLowerCase();
      const nameCounts = new Map<string, number>();
      for (const r of items) {
        if (!r.name) continue;
        nameCounts.set(nameOf(r), (nameCounts.get(nameOf(r)) ?? 0) + 1);
      }
      const duplicate = Array.from(nameCounts.entries()).find(([, c]) => c > 1)?.[0];
      const payload = duplicate
        ? { ambiguous: true, duplicateName: duplicate, hint: "ask_for_email", items }
        : { items };
      return { result: payload, record: record(name, args, payload) };
    }

    case "searchBusinesses": {
      const q = String(args.query ?? "").trim().toLowerCase();
      const kind = ["customer", "host_client", "sdp_owned"].includes(args.kind) ? String(args.kind) : undefined;
      const limit = Math.min(20, Math.max(1, Number(args.limit) || 5));

      // Default searches BOTH registered businesses and host clients — a plain
      // company name in a user query could be either.
      let candidates: any[] = [];
      if (ctx.role === "sdp_internal") {
        candidates = filterBusinessesForSdp(ctx.user, await storage.getBusinesses().catch(() => []));
      } else if (ctx.role === "business_user" && ctx.businessId) {
        const [own, hosted] = await Promise.all([
          storage.getBusinessesForUser(ctx.user.id).catch(() => []),
          storage.getHostClientsForBusiness(ctx.businessId).catch(() => []),
        ]);
        const seen = new Set<string>();
        candidates = [...own, ...hosted].filter((b: any) => (seen.has(b.id) ? false : (seen.add(b.id), true)));
      }
      const nameById = new Map<string, string>(candidates.map((b: any) => [b.id, b.name]));
      const filtered = candidates
        // Hide SDP-owned unless explicitly asked for by an admin.
        .filter((b: any) => (b.isSdpOwned ? ctx.role === "sdp_internal" && kind === "sdp_owned" : true))
        .filter((b: any) => {
          if (kind === "customer") return b.isRegistered !== false;
          if (kind === "host_client") return b.isRegistered === false;
          if (kind === "sdp_owned") return b.isSdpOwned === true;
          return true;
        })
        .filter((b: any) => !q || (b.name ?? "").toLowerCase().includes(q))
        .slice(0, limit)
        .map((b: any) => toBusinessRow(b, nameById));
      const payload = { items: filtered };
      return { result: payload, record: record(name, args, payload) };
    }

    case "listPrimers": {
      const primers = listPrimersForRole(ctx.role, args.topic ? String(args.topic) : undefined);
      const payload = {
        items: primers.map((p) => ({ slug: p.slug, title: p.title, summary: p.summary, updated: p.updated })),
      };
      return { result: payload, record: record(name, args, payload) };
    }

    case "getPrimer": {
      const slug = String(args.slug ?? "").trim();
      const primer = slug ? getPrimer(slug, ctx.role) : null;
      const payload = primer
        ? { slug: primer.slug, title: primer.title, updated: primer.updated, body: primer.body }
        : { error: "primer_not_found_or_forbidden", slug };
      return { result: payload, record: record(name, args, payload) };
    }

    case "getCountryEmploymentRules": {
      // Shared with the country-intel Q&A service — payload built in one place.
      const payload = await buildCountryEmploymentContext({
        country: args.country ? String(args.country) : "",
        jurisdiction: args.jurisdiction ? String(args.jurisdiction) : undefined,
      });
      return { result: payload, record: record(name, args, payload) };
    }

    case "estimateEmploymentCost": {
      const country = args.country ? String(args.country) : "";
      const employmentType = args.employmentType === "Contractor" ? "Contractor" : "Employee";
      const salary = Number(args.annualSalary);
      const jurisdiction = args.jurisdiction ? String(args.jurisdiction).trim() : undefined;
      if (!country) {
        const payload = { error: "country_required" };
        return { result: payload, record: record(name, args, payload) };
      }
      if (!Number.isFinite(salary) || salary < 0) {
        const payload = { error: "invalid_salary", input: args.annualSalary ?? null };
        return { result: payload, record: record(name, args, payload) };
      }
      const context = await buildCountryEmploymentContext({ country, jurisdiction });
      if ("error" in context) {
        const payload = { error: "unknown_country", input: country, supported: context.supported };
        return { result: payload, record: record(name, args, payload) };
      }
      const category = employmentType === "Contractor" ? "contractor_standard" : "employment";
      const jurisdictionApplied = context.jurisdictionItems ? context.jurisdictionRequested : undefined;
      const items = costItemsFor(context.costItems, { category, jurisdiction: jurisdictionApplied ?? null });
      const breakdown = computeCostBreakdown(items, salary);
      const payload = {
        country: context.country.name,
        countryCode: context.country.code,
        currency: context.country.currency,
        employmentType,
        baseSalary: breakdown.base,
        jurisdictionApplied,
        onCostBreakdown: breakdown.lines.map((l) => ({
          id: l.itemKey,
          name: l.name,
          description: l.description,
          stateProvince: l.stateProvince,
          type: l.calcType,
          ratePct: l.calcType === "flat" ? undefined : l.value,
          amount: l.amount,
        })),
        onCostTotal: breakdown.onCostTotal,
        totalEmployerCost: breakdown.totalEmployerCost,
        sourceNote:
          "SDP Cost Settings math — the same items and rates the Quotes page and the /resources calculator use.",
      };
      return { result: payload, record: record(name, args, payload) };
    }

    case "summariseNumbers": {
      const rows = Array.isArray(args.rows) ? args.rows : [];
      const sumField = args.sumField ? String(args.sumField) : "amount";
      const groupBy = args.groupBy ? String(args.groupBy) : null;
      const totals: Record<string, { sum: number; count: number }> = {};
      for (const r of rows) {
        if (!r || typeof r !== "object") continue;
        const key = groupBy ? String((r as any)[groupBy] ?? "(unspecified)") : "(all)";
        const raw = (r as any)[sumField];
        const n = Number(raw);
        if (!Number.isFinite(n)) continue;
        if (!totals[key]) totals[key] = { sum: 0, count: 0 };
        totals[key].sum += n;
        totals[key].count += 1;
      }
      const grouped = Object.entries(totals).map(([key, v]) => ({
        key,
        sum: Number(v.sum.toFixed(2)),
        count: v.count,
      }));
      const payload = { groupBy, sumField, groups: grouped, rowsSeen: rows.length };
      return { result: payload, record: record(name, args, payload) };
    }

    default: {
      const payload = { error: `Unknown tool: ${name}` };
      return { result: payload, record: record(name, args, payload) };
    }
  }
}
