import type { CustomerOpportunity } from "@/features/customers/lib/customer-intelligence";
import { createFileRoute, Outlet, useRouterState } from "@tanstack/react-router";
import { CustomersPage } from "@/features/customers/components/CustomersPage";

export const Route = createFileRoute("/_authenticated/admin/b/$slug/customers")({
  validateSearch: (search: Record<string, unknown>): { insight?: CustomerOpportunity } => ({
    insight:
      search.insight === "inactiveVip" ||
      search.insight === "inactiveRepeat" ||
      search.insight === "firstTime"
        ? search.insight
        : undefined,
  }),
  component: CustomersRoute,
});

function CustomersRoute() {
  const { slug } = Route.useParams();
  const { insight } = Route.useSearch();
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const listPath = `/admin/b/${encodeURIComponent(slug)}/customers`;
  if (pathname.replace(/\/+$/, "") !== listPath) return <Outlet />;
  return <CustomersPage slug={slug} initialInsight={insight} />;
}
