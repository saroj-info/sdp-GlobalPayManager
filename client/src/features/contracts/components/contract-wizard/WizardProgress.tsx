
import type { ContractWizardState } from "@/features/contracts/hooks/useContractWizard";

/** The four numbered steps at the top. */
export function WizardProgress({ wizard }: { wizard: ContractWizardState }) {
  const { step } = wizard;

  return (
    <div className="mb-8">
      <div className="flex items-center">
        <div className={`flex items-center ${step >= 1 ? 'text-primary-600' : 'text-secondary-500'}`}>
          <div className={`w-8 h-8 ${step >= 1 ? 'bg-primary-500 text-white' : 'bg-secondary-200 text-secondary-500'} rounded-full flex items-center justify-center text-sm font-medium`}>
            1
          </div>
          <span className="ml-2 text-sm font-medium">Worker & Location</span>
        </div>
        <div className="flex-1 h-1 bg-secondary-200 mx-2">
          <div className={`h-1 bg-primary-500 ${step > 1 ? 'w-full' : 'w-0'} transition-all`}></div>
        </div>
        <div className={`flex items-center ${step >= 2 ? 'text-primary-600' : 'text-secondary-500'}`}>
          <div className={`w-8 h-8 ${step >= 2 ? 'bg-primary-500 text-white' : 'bg-secondary-200 text-secondary-500'} rounded-full flex items-center justify-center text-sm font-medium`}>
            2
          </div>
          <span className="ml-2 text-sm font-medium">Customer Details</span>
        </div>
        <div className="flex-1 h-1 bg-secondary-200 mx-2">
          <div className={`h-1 bg-primary-500 ${step > 2 ? 'w-full' : 'w-0'} transition-all`}></div>
        </div>
        <div className={`flex items-center ${step >= 3 ? 'text-primary-600' : 'text-secondary-500'}`}>
          <div className={`w-8 h-8 ${step >= 3 ? 'bg-primary-500 text-white' : 'bg-secondary-200 text-secondary-500'} rounded-full flex items-center justify-center text-sm font-medium`}>
            3
          </div>
          <span className="ml-2 text-sm font-medium">Billing Setup</span>
        </div>
        <div className="flex-1 h-1 bg-secondary-200 mx-2">
          <div className={`h-1 bg-primary-500 ${step > 3 ? 'w-full' : 'w-0'} transition-all`}></div>
        </div>
        <div className={`flex items-center ${step >= 4 ? 'text-primary-600' : 'text-secondary-500'}`}>
          <div className={`w-8 h-8 ${step >= 4 ? 'bg-primary-500 text-white' : 'bg-secondary-200 text-secondary-500'} rounded-full flex items-center justify-center text-sm font-medium`}>
            4
          </div>
          <span className="ml-2 text-sm font-medium">Contract Details</span>
        </div>
      </div>
    </div>
  );
}
