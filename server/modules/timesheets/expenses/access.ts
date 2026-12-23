/** Who may read and change a timesheet's expenses. */
import { fail, type Result } from "../../../lib/result";
import { storage } from "../../../storage";
import { isTimesheetEditable, resolveTimesheetAccess } from "../authorize";

/**
 * Null when allowed, else the refusal. Reading needs read access (the host
 * client of the contract included); adding, changing or removing needs manage
 * access (worker / employing business / SDP) and a draft or rejected timesheet.
 */
export async function checkExpenseAccess(actor: any, timesheetId: string, access: 'read' | 'manage'): Promise<Result | null> {
  const timesheet = await storage.getTimesheetById(timesheetId);
  if (!timesheet) return fail(404, { message: "Timesheet not found" });
  const result = await resolveTimesheetAccess(actor, timesheet, access);
  if (!result.allowed) return fail(result.status, { message: result.message });
  if (access === 'manage' && !isTimesheetEditable(timesheet.status)) {
    return fail(409, { code: 'TIMESHEET_NOT_EDITABLE', message: "Expenses can only be changed on a draft or rejected timesheet." });
  }
  return null;
}
