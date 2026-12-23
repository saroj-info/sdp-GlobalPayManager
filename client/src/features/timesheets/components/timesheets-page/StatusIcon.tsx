import { CheckCircle, XCircle, Clock, Edit } from "lucide-react";

export function StatusIcon({ status }: { status: string }) {
  if (status === 'approved') return <CheckCircle className="h-3.5 w-3.5" />;
  if (status === 'rejected') return <XCircle className="h-3.5 w-3.5" />;
  if (status === 'submitted') return <Clock className="h-3.5 w-3.5" />;
  return <Edit className="h-3.5 w-3.5" />;
}
