import { Checkbox } from "@/components/ui/checkbox";
import { validateCostDependencies } from "@shared/costBasis";

interface BasisOption { id: string; name: string; basisCostIds?: string[] }

/** Cost dependencies only: does not define another catalogue of pay items. */
export function CostBasisPicker({ id, options, selected, onChange, disabled = false, validateGraph = true }: {
  id: string;
  options: BasisOption[];
  selected: string[];
  onChange: (ids: string[]) => void;
  disabled?: boolean;
  validateGraph?: boolean;
}) {
  return <fieldset disabled={disabled} className="mt-2 rounded border border-secondary-200 bg-white p-2">
    <legend className="px-1 text-xs font-medium text-secondary-700">Calculate on gross pay plus</legend>
    <p className="mb-2 text-xs text-secondary-500">Leave all unticked to use gross pay only. Excluded or inapplicable costs contribute zero.</p>
    <div className="flex flex-wrap gap-x-4 gap-y-2">
      {options.filter(o => o.id !== id).map(option => {
        const checked = selected.includes(option.id);
        const next = checked ? selected.filter(key => key !== option.id) : [...selected, option.id];
        const invalid = !checked && validateGraph && !!validateCostDependencies(options.map(o => o.id === id ? { ...o, basisCostIds: next } : o));
        return <label key={option.id} className="flex items-center gap-2 text-xs text-secondary-800">
          <Checkbox checked={checked} disabled={disabled || invalid} onCheckedChange={() => onChange(next)} aria-label={`Include ${option.name} in calculation base`} />
          {option.name || "Untitled cost"}{invalid && <span className="text-secondary-500">(circular)</span>}
        </label>;
      })}
      {options.filter(o => o.id !== id).length === 0 && <span className="text-xs text-secondary-500">No other cost items.</span>}
    </div>
  </fieldset>;
}
