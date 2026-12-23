/**
 * Business dashboard: where the business stands with "Request to engage workers
 * through your business" (every country requested), and the next step. Links to /business-profile?tab=employing.
 * Only for customer businesses (host clients and the SDP-owned row never see it).
 */

import { useLocation } from "wouter";
import { Landmark } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/hooks/useAuth";
import { requiresBusinessProfile } from "@shared/businessProfile";
import { BUSINESS_ENTITY_STATUS_LABEL, ENTITY_REQUEST_TITLE, type BusinessEntityStatus } from "@shared/employerEntity";
import { EntityStatusBadge, useEntityRequest } from "@/features/businesses/components/employing-entity-request";

export function EntityRequestCard() {
  const { user } = useAuth();
  const [, setLocation] = useLocation();
  const business = (user as any)?.business;
  const eligible = (user as any)?.userType === "business_user" && requiresBusinessProfile(business);
  const { data } = useEntityRequest(undefined, eligible);
  if (!eligible || !data) return null;

  const entities = data.entities;
  const namesWith = (st: BusinessEntityStatus) => entities.filter((e) => e.status === st).map((e) => e.countryName ?? e.countryId);
  const groups: Array<[BusinessEntityStatus, string[]]> = (
    ["approved", "more_info_requested", "pending", "rejected", "revoked"] as BusinessEntityStatus[]
  ).map((st) => [st, namesWith(st)] as [BusinessEntityStatus, string[]]).filter(([, n]) => n.length > 0);
  const needsAnswer = namesWith("more_info_requested").length > 0;
  const home = data.profile.countryName ?? "your country";
  // The badge shows the most pressing status: waiting on the business, then approved, then under review.
  const status = (needsAnswer ? "more_info_requested"
    : namesWith("approved").length ? "approved"
    : namesWith("pending").length ? "pending"
    : entities[0]?.status ?? null) as BusinessEntityStatus | null;
  const text = entities.length === 0
    ? `Employ and pay workers in ${home} (or through a subsidiary in another country) with SDP Global Pay as the platform. SDP reviews each request.`
    : groups.map(([st, names]) => `${BUSINESS_ENTITY_STATUS_LABEL[st]}: ${names.join(", ")}`).join(" · ");
  const cta = needsAnswer ? "Respond to SDP" : entities.length === 0 ? ENTITY_REQUEST_TITLE : "View requests";
  const c = { text, cta };

  return (
    <div className="flex flex-wrap items-center gap-4 rounded-lg border bg-white p-4" data-testid="card-dashboard-entity-request">
      <Landmark className="h-5 w-5 shrink-0 text-accent-600" />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-semibold text-secondary-900">Engage workers through your business</span>
          <EntityStatusBadge status={status} />
        </div>
        <p className="text-sm text-secondary-600">{c.text}</p>
      </div>
      <Button
        type="button"
        variant={needsAnswer || entities.length === 0 ? "default" : "outline"}
        size="sm"
        onClick={() => setLocation("/business-profile?tab=employing")}
        data-testid="button-dashboard-entity-request"
      >
        {c.cta}
      </Button>
    </div>
  );
}
