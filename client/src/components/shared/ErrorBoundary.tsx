import { Component, type ErrorInfo, type ReactNode } from "react";
import { AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";

/** Shows a message instead of a blank screen when a page crashes while it is drawn. Give it a `key` to reset it. */
export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("Page crashed:", error.message, info.componentStack);
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="flex min-h-[60vh] items-center justify-center p-6" role="alert" data-testid="page-crashed">
        <div className="max-w-md text-center">
          <AlertTriangle className="mx-auto h-10 w-10 text-amber-500" />
          <h2 className="mt-3 text-lg font-semibold text-secondary-900">Something went wrong</h2>
          <p className="mt-1 text-sm text-secondary-600">This page could not be shown. Reload it, and contact support if it happens again.</p>
          <Button className="mt-4" onClick={() => window.location.reload()} data-testid="button-reload-page">Reload page</Button>
        </div>
      </div>
    );
  }
}
