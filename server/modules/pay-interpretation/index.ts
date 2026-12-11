import { registerPayInterpreter } from "./registry";
import { auPayInterpreterPlugin } from "./auPlugin";

// Register built-in country pay interpretation plugins at module load.
// Additional countries (e.g. NZ, UK, US) register here without changing the UI or invoicing/payroll pipeline.
registerPayInterpreter(auPayInterpreterPlugin);

export { registerPayInterpretationRoutes } from "./controller";
export { payInterpretationService } from "./service";
export { payInterpretationRepository } from "./repository";
export {
  doesContractRequireInterpretation,
  getInterpreterForContract,
  getInterpreterForCountry,
  getRegisteredPayInterpreters,
  registerPayInterpreter,
  type PayInterpreterPlugin,
} from "./registry";
