/** Shared dependency evaluation for quotes and country employer-cost estimates.
 * This is cost configuration, not a second catalogue of payroll pay items.
 */
import { calcCostAmount, type CostCalcInput } from "./countryCosts";

export interface DependentCost extends CostCalcInput {
  id: string;
  name?: string;
  applies?: boolean;
  basisCostIds?: string[];
}

export function validateCostDependencies(lines: Pick<DependentCost, "id" | "name" | "basisCostIds">[]): string | null {
  const byId = new Map(lines.map(l => [l.id, l]));
  if (byId.size !== lines.length) return "Cost items must have unique identifiers.";
  const visiting = new Set<string>();
  const done = new Set<string>();
  const visit = (id: string): string | null => {
    if (visiting.has(id)) return "Cost calculation bases cannot contain a circular dependency.";
    if (done.has(id)) return null;
    const line = byId.get(id);
    if (!line) return "A calculation base references a missing cost item.";
    if (new Set(line.basisCostIds ?? []).size !== (line.basisCostIds ?? []).length) return "A calculation base cannot include the same cost twice.";
    visiting.add(id);
    for (const dep of line.basisCostIds ?? []) {
      if (dep === id) return "A cost cannot include itself in its calculation base.";
      const error = visit(dep);
      if (error) return error;
    }
    visiting.delete(id);
    done.add(id);
    return null;
  };
  for (const line of lines) {
    const error = visit(line.id);
    if (error) return error;
  }
  return null;
}

export function evaluateCostDependencies(lines: DependentCost[], pay: number): Map<string, { amount: number; effectiveBase: number }> {
  const error = validateCostDependencies(lines);
  if (error) throw new Error(error);
  const byId = new Map(lines.map(l => [l.id, l]));
  const amounts = new Map<string, { amount: number; effectiveBase: number }>();
  const visit = (id: string): { amount: number; effectiveBase: number } => {
    const cached = amounts.get(id);
    if (cached) return cached;
    const line = byId.get(id)!;
    const base = pay + (line.basisCostIds ?? []).reduce((sum, dep) => sum + visit(dep).amount, 0);
    const calculated = line.applies === false ? { amount: 0, effectiveBase: base } : calcCostAmount(line, base);
    const result = { ...calculated, amount: Math.round((calculated.amount + Number.EPSILON) * 100) / 100 };
    amounts.set(id, result);
    return result;
  };
  for (const line of lines) visit(line.id);
  return amounts;
}
