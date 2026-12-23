/**
 * Public surface of the contracts module.
 * External callers import from here.
 */

export { registerContractsRoutes } from "./routes";
export { listContracts } from "./listService";
export type { ContractListQuery, ContractListResult } from "./types";

// Enrichment helpers — also consumed by the legacy `GET /api/contracts` handler
// and by other routes that need to attach derived data to a list of contracts.
export {
  addDerivedStatusToContracts,
  addRemunerationLinesToContracts,
  addRateLinesToContracts,
  addBillingLinesToContracts,
  addRenewalLinksToContracts,
  normalizeDateFields,
} from "./enrichment";
export type { ContractLinkSummary } from "./enrichment";
