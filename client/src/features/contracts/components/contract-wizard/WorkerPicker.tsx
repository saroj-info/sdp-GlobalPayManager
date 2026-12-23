import { List as ListIcon, LayoutGrid, Search, UserCheck, UserX, MapPin, ExternalLink } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import type { ContractWizardState } from "@/features/contracts/hooks/useContractWizard";

/** Search and pick the worker, or add one. */
export function WorkerPicker({ wizard }: { wizard: ContractWizardState }) {
  const {
    workerViewMode, setWorkerViewMode, workerSearch, setWorkerSearch, formData, setFormData,
    filteredWorkers, workerInviteState, onOpenChange, navigate,
  } = wizard;

  return (
    <div>
      <div className="flex items-center justify-between mb-3">
        <Label className="text-sm font-medium text-secondary-700">
          Select Worker
        </Label>
        <div className="flex items-center gap-2">
          {/* View Toggle */}
          <div className="flex items-center border rounded-lg p-1">
            <Button
              type="button"
              variant={workerViewMode === 'list' ? 'default' : 'ghost'}
              size="sm"
              onClick={() => setWorkerViewMode('list')}
              className="h-7 px-2"
            >
              <ListIcon className="h-4 w-4" />
            </Button>
            <Button
              type="button"
              variant={workerViewMode === 'card' ? 'default' : 'ghost'}
              size="sm"
              onClick={() => setWorkerViewMode('card')}
              className="h-7 px-2"
            >
              <LayoutGrid className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </div>

      {/* Search Input */}
      <div className="relative mb-3">
        <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-secondary-400" />
        <Input
          type="text"
          placeholder="Search workers by name, email, or country..."
          value={workerSearch}
          onChange={(e) => setWorkerSearch(e.target.value)}
          className="pl-10"
          data-testid="input-search-worker"
        />
      </div>

      {/* Worker List */}
      <RadioGroup
        value={formData.workerId}
        onValueChange={(value) => setFormData({ ...formData, workerId: value })}
        className={workerViewMode === 'list' 
          ? "space-y-2 max-h-96 overflow-y-auto border border-secondary-200 rounded-lg p-4" 
          : "grid grid-cols-1 md:grid-cols-2 gap-3 max-h-96 overflow-y-auto border border-secondary-200 rounded-lg p-4"}
      >
        {filteredWorkers && filteredWorkers.length > 0 ? filteredWorkers.map((worker: any, _wi: number) => {
          const state = workerInviteState(worker);
          const stateUi = state === 'active'
            ? { icon: UserCheck, label: 'Active', cls: 'text-green-600' }
            : state === 'accepted'
              ? { icon: UserCheck, label: 'Accepted', cls: 'text-emerald-600' }
              : state === 'invited'
                ? { icon: UserX, label: 'Invited', cls: 'text-blue-600' }
                : { icon: UserX, label: 'Pending', cls: 'text-amber-600' };
          const StateIcon = stateUi.icon;
          return workerViewMode === 'list' ? (
            <div key={worker.id} className="flex items-center space-x-3 p-3 border border-secondary-200 rounded-lg hover:border-primary-300 transition-colors">
              <RadioGroupItem value={worker.id} id={worker.id} />
              <div className="w-10 h-10 bg-primary-100 rounded-full flex items-center justify-center flex-shrink-0">
                <span className="text-primary-700 text-sm font-medium">
                  {worker.firstName[0]}{worker.lastName[0]}
                </span>
              </div>
              <div className="flex-1 min-w-0">
                <Label htmlFor={worker.id} className="font-medium text-secondary-900 cursor-pointer block">
                  <span className="inline-flex items-center gap-2">
                    {worker.firstName} {worker.lastName}
                    {worker.isQuoteWorker && (
                      <span
                        className="text-[10px] uppercase tracking-wide font-medium px-1.5 py-0.5 rounded border border-blue-300 text-blue-700"
                        title="From the quote: created as a worker when this contract is saved, and emailed their login details."
                        data-testid="badge-quote-worker"
                      >
                        From quote · new
                      </span>
                    )}
                    {worker.business?.isSdpOwned && (
                      <span
                        className="text-[10px] uppercase tracking-wide font-medium px-1.5 py-0.5 rounded border border-primary-300 text-primary-700"
                        title="SDP-employed worker — sharing them into this business will surface them on the business's workforce."
                      >
                        SDP
                      </span>
                    )}
                  </span>
                </Label>
                <div className="text-sm text-secondary-600 truncate">{worker.email}</div>
              </div>
              <div className="flex items-center gap-3 flex-shrink-0">
                <div className="flex items-center gap-1 text-xs">
                  <MapPin className="h-3 w-3 text-secondary-400" />
                  <span className="text-secondary-600">{worker.country?.name}</span>
                </div>
                <div className={`flex items-center gap-1 text-xs ${stateUi.cls}`}>
                  <StateIcon className="h-3 w-3" />
                  <span>{stateUi.label}</span>
                </div>
              </div>
            </div>
          ) : (
            <div key={worker.id} className="relative">
              <RadioGroupItem value={worker.id} id={`card-${worker.id}`} className="absolute top-3 left-3 z-10" />
              <Label htmlFor={`card-${worker.id}`} className="block p-4 pl-10 border border-secondary-200 rounded-lg hover:border-primary-300 transition-colors cursor-pointer">
                <div className="flex items-center gap-3 mb-2">
                  <div className="w-10 h-10 bg-primary-100 rounded-full flex items-center justify-center flex-shrink-0">
                    <span className="text-primary-700 text-sm font-medium">
                      {worker.firstName[0]}{worker.lastName[0]}
                    </span>
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="font-medium text-secondary-900 truncate inline-flex items-center gap-2">
                      {worker.firstName} {worker.lastName}
                      {worker.isQuoteWorker && (
                        <span className="text-[10px] uppercase tracking-wide font-medium px-1.5 py-0.5 rounded border border-blue-300 text-blue-700">
                          From quote · new
                        </span>
                      )}
                      {worker.business?.isSdpOwned && (
                        <span
                          className="text-[10px] uppercase tracking-wide font-medium px-1.5 py-0.5 rounded border border-primary-300 text-primary-700"
                          title="SDP-employed worker — sharing them into this business will surface them on the business's workforce."
                        >
                          SDP
                        </span>
                      )}
                    </div>
                  </div>
                </div>
                <div className="text-sm text-secondary-600 truncate mb-2">{worker.email}</div>
                <div className="flex items-center justify-between text-xs">
                  <div className="flex items-center gap-1 text-secondary-600">
                    <MapPin className="h-3 w-3" />
                    <span>{worker.country?.name}</span>
                  </div>
                  <div className={`flex items-center gap-1 ${stateUi.cls}`}>
                    <StateIcon className="h-3 w-3" />
                    <span>{stateUi.label}</span>
                  </div>
                </div>
              </Label>
            </div>
          );
        }) : (
          <div className="text-center py-8 text-secondary-500 col-span-full">
            {workerSearch.trim() ? 'No workers found matching your search.' : 'No workers available. Please add workers first.'}
          </div>
        )}
      </RadioGroup>

      {/* Add New Worker link */}
      <div className="mt-2 text-sm text-secondary-500">
        Can't find the worker?{' '}
        <button
          type="button"
          className="text-primary-600 hover:text-primary-700 underline inline-flex items-center gap-1"
          onClick={() => {
            onOpenChange(false);
            navigate('/workforce?addWorker=true');
          }}
        >
          Add a new worker
          <ExternalLink className="h-3 w-3" />
        </button>
      </div>
    </div>
  );
}
