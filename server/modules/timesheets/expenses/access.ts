/** Who may read and change a timesheet's expenses. */
import { storage } from "../../../storage";
import { isTimesheetEditable, resolveTimesheetAccess } from "../authorize";

// Timesheet Expense routes. Reading needs read access (the host client of
// the contract included); adding, changing or removing needs manage access
// (worker / employing business / SDP) and a draft or rejected timesheet.
export const loadTimesheetForExpenses = async (req: any, res: any, access: 'read' | 'manage') => {
  const timesheet = await storage.getTimesheetById(req.params.id);
  if (!timesheet) { res.status(404).json({ message: "Timesheet not found" }); return null; }
  const result = await resolveTimesheetAccess(req.user, timesheet, access);
  if (!result.allowed) { res.status(result.status).json({ message: result.message }); return null; }
  if (access === 'manage' && !isTimesheetEditable(timesheet.status)) {
    res.status(409).json({ code: 'TIMESHEET_NOT_EDITABLE', message: "Expenses can only be changed on a draft or rejected timesheet." });
    return null;
  }
  return timesheet;
};
