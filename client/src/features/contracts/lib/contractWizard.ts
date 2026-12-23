/** Contract wizard: props and the quote prefill. */
/**
 * "Convert quote to contract" (features/quotes): the
 * quote's values land in the create-mode form and `sourceQuoteId` rides the
 * POST so the server links the quote to the new contract.
 */
export interface ContractWizardPrefill {
  sourceQuoteId: string;
  formData: Record<string, string | number | boolean>;
  /**
   * The employee named on the quote. Step 1 preselects the existing worker with
   * that id / email, else a "From quote" placeholder (`QUOTE_WORKER_ID`) that is
   * turned into a real worker by `POST /api/quotes/:id/worker` just before the
   * contract POST; the server then emails the worker their login.
   */
  quoteWorker?: {
    firstName: string;
    lastName: string;
    email: string;
    workerType: 'employee' | 'contractor';
    workerId?: string | null;
  } | null;
}

/** Step 1's placeholder for a quote's employee who is not a worker yet. */
export const QUOTE_WORKER_ID = '__quote__';

export interface ContractWizardModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  workers: any[];
  countries: any[];
  editMode?: boolean;
  existingContract?: any;
  preselectedWorkerId?: string;
  /** Create mode only. Mount the modal when the prefill is ready; the reset effect keys on `sourceQuoteId`. */
  prefill?: ContractWizardPrefill | null;
  /** Create mode only: the new contract's id, after the usual invalidation and close. */
  onCreated?: (contractId: string) => void;
}
