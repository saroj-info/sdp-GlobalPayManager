/**
 * Country-agnostic Pay Interpretation plugin registry.
 *
 * New countries (e.g. NZ, UK, US) plug in here by registering a `PayInterpreterPlugin`
 * that outputs normalized `PayInterpretationEngineResult` pay lines. The review queue,
 * override audit trail, auto-invoicing gate, and Payroll-Ready handoff work identically
 * across every registered country.
 */

import type { PayInterpretationEngineResult } from "../../../shared/payInterpretationEngine";
import { isPayInterpretationEnabled } from "../../lib/featureFlags";

export interface PayInterpreterPlugin {
  countryCode: string; // Uppercase ISO2, e.g. 'AU', 'NZ', 'UK'
  engineKey: string; // e.g. 'au_fwc_award'
  displayName: string;
  /** Returns true when a contract requires pay-rule interpretation before invoicing & payroll. */
  requiresInterpretation(contract: any): boolean;
  /** Runs the country-specific pay rules against a single pay-period timesheet. */
  interpret(args: {
    contract: any;
    timesheet: any;
    entries: any[];
  }): Promise<PayInterpretationEngineResult>;
}

const registry = new Map<string, PayInterpreterPlugin>();

export function registerPayInterpreter(plugin: PayInterpreterPlugin): void {
  registry.set(plugin.countryCode.toUpperCase(), plugin);
}

export function getRegisteredPayInterpreters(): PayInterpreterPlugin[] {
  return Array.from(registry.values());
}

export function getInterpreterForCountry(countryCode?: string | null): PayInterpreterPlugin | null {
  if (!countryCode) return null;
  return registry.get(String(countryCode).trim().toUpperCase()) ?? null;
}

/** `null` while the feature flag is off: every contract then invoices on approval as before. */
export function getInterpreterForContract(contract: any): PayInterpreterPlugin | null {
  if (!isPayInterpretationEnabled()) return null;
  if (!contract) return null;
  const plugin = getInterpreterForCountry(contract.countryId);
  if (!plugin) return null;
  return plugin.requiresInterpretation(contract) ? plugin : null;
}

export function doesContractRequireInterpretation(contract: any): boolean {
  return getInterpreterForContract(contract) !== null;
}
