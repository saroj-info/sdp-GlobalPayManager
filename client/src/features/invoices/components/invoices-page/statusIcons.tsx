import { Clock, FileText, AlertCircle, CheckCircle, XCircle, DollarSign } from "lucide-react";

export const statusIcons = {
  draft: Clock,
  submitted: FileText,
  under_review: AlertCircle,
  approved: CheckCircle,
  rejected: XCircle,
  paid: DollarSign,
};
