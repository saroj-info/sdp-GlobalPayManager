import { AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { extractApiErrorMessage } from "@/lib/apiError";

/** Shown where a list would be when it failed to load, so a failure never looks like "no data". */
export function LoadError({ error, fallback, onRetry }: { error: unknown; fallback: string; onRetry: () => void }) {
  return (
    <div className="rounded-lg border bg-white p-10 text-center" role="alert" data-testid="load-error">
      <AlertTriangle className="mx-auto h-8 w-8 text-amber-500" />
      <p className="mt-3 text-sm text-secondary-700">{extractApiErrorMessage(error, fallback)}</p>
      <Button variant="outline" size="sm" className="mt-4" onClick={onRetry} data-testid="button-retry-load">Try again</Button>
    </div>
  );
}
