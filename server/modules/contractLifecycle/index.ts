/**
 * Public surface of the contract lifecycle module: renewal, extension,
 * host client confirmation, acknowledgment on behalf of the worker and deletion.
 */
export { registerContractLifecycleRoutes } from "./controller";
export { contractLifecycleService, createContractLifecycleService } from "./service";
export type { ContractLifecycleDeps } from "./service";
export { countContractActivity, deleteContractWithLinks, countContractsForWorkerAndBusiness } from "./repository";
export type { AuthUser, Result, RenewResult, ExtendResult, ConfirmationResult, RecordAcknowledgmentResult, DeletionCheck, ContractActivityCounts, DeleteOutcome, DeleteContractResult } from "./types";
