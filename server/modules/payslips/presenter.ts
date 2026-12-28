/** Payslip rows as sent to the client. */
import { ObjectStorageService } from "../../lib/objectStorage/objectStorage";
import { businessEntitiesService } from "../businessEntities";

// Payslip routes for SDP internal users
// Rewrite legacy `https://storage.googleapis.com/...` (expired PUT URLs
 // saved before we introduced normalization on write) to the stable
 // `/objects/<id>` form. Frontends that hit /objects/* stream via the
 // GCS SDK and never see ExpiredToken / SignatureDoesNotMatch errors.
export const normalizePayslipRow = (row: any) => {
  // The uploader is joined as a whole `users` row: send only what the table shows
  // (never the password hash or 2FA fields).
  const u = row?.uploadedByUser;
  const safeRow = u
    ? { ...row, uploadedByUser: { id: u.id, firstName: u.firstName ?? null, lastName: u.lastName ?? null, email: u.email ?? null } }
    : row;
  if (!safeRow?.payslipFileUrl) return safeRow;
  try {
    const svc = new ObjectStorageService();
    return { ...safeRow, payslipFileUrl: svc.normalizeObjectEntityPath(String(safeRow.payslipFileUrl)) };
  } catch {
    return safeRow;
  }
};

// Normalises rows and adds `employerName`: the business's own entity when it
// issued the payslip (SaaS mode), else null (SDP as employer).
export const presentPayslips = async (rows: any[]) => {
  const names = await businessEntitiesService.entityNames(rows.map((r) => r.businessEntityId).filter(Boolean));
  return rows.map((r) => ({
    ...normalizePayslipRow(r),
    employerName: r.businessEntityId ? names.get(r.businessEntityId) ?? null : null,
  }));
};
