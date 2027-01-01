import { useRef, useState } from "react";
import { useBrowserOnline } from "@/lib/browser-connectivity";
import { AlertTriangle, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { OsEmptyState } from "./os-empty-state";

export type LoadableQuery = {
  isLoading: boolean;
  isError: boolean;
  isPaused?: boolean;
  /** What the query holds already, if anything. */
  data?: unknown;
  refetch: () => Promise<unknown>;
};

/**
 * One state for the queries a screen needs: loading until all have loaded, and
 * failed when any failed, so a failed load is never shown as empty data. A query that already
 * holds its data is ready whatever a later refresh does: a dropped connection never takes a
 * loaded screen away.
 */
export function combinedLoadState(queries: LoadableQuery[]): "loading" | "failed" | "ready" {
  const waiting = queries.filter((query) => query.data === undefined);
  if (waiting.some((query) => query.isError || query.isPaused)) return "failed";
  if (waiting.some((query) => query.isLoading)) return "loading";
  return "ready";
}

/** Shown when a screen's data could not be loaded; "Try again" reloads every query. */
export function OsLoadFailedState({
  isAr,
  title,
  description,
  queries,
  compact = false,
}: {
  isAr: boolean;
  title: string;
  description?: string;
  queries: LoadableQuery[];
  compact?: boolean;
}) {
  const online = useBrowserOnline();
  const [busy, setBusy] = useState(false);
  const running = useRef(false);
  const retry = async () => {
    if (!online || running.current) return;
    running.current = true;
    setBusy(true);
    try {
      await Promise.allSettled(queries.map(async (query) => query.refetch()));
    } finally {
      running.current = false;
      setBusy(false);
    }
  };
  return (
    <OsEmptyState
      icon={AlertTriangle}
      compact={compact}
      title={<span role="alert">{title}</span>}
      description={
        !online
          ? isAr
            ? "أعد الاتصال بالإنترنت ثم حاول مرة أخرى."
            : "Reconnect to the internet, then try again."
          : description
      }
      action={
        <Button
          type="button"
          variant="outline"
          disabled={!online || busy}
          aria-busy={busy}
          onClick={() => void retry()}
        >
          <RefreshCw
            aria-hidden
            className={busy ? "h-4 w-4 me-1.5 animate-spin" : "h-4 w-4 me-1.5"}
          />
          {isAr ? "إعادة المحاولة" : "Try again"}
        </Button>
      }
    />
  );
}
