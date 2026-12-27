import type { ReactNode } from "react";
import {
  combinedLoadState,
  OsLoadFailedState,
  type LoadableQuery,
} from "@/components/os/os-load-failed-state";
import { CardPlaceholder } from "./CardPlaceholder";

/** Each card waits only for the reads it needs; failed data never becomes an empty count. */
export function DashboardReadSection({
  queries,
  isAr,
  title,
  children,
  className,
  loading,
}: {
  queries: LoadableQuery[];
  isAr: boolean;
  title: string;
  children: ReactNode;
  className?: string;
  loading?: ReactNode;
}) {
  const state = combinedLoadState(queries);
  if (state === "failed")
    return (
      <div className={className}>
        <OsLoadFailedState compact isAr={isAr} title={title} queries={queries} />
      </div>
    );
  if (state === "loading")
    return (
      loading ?? (
        <CardPlaceholder
          className={className ?? ""}
          label={isAr ? "جاري تحميل البيانات" : "Loading data"}
        />
      )
    );
  return children;
}
