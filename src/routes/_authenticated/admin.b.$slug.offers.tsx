import { createFileRoute } from "@tanstack/react-router";
import { OffersOverviewPage } from "@/features/offers-overview/components/OffersOverviewPage";

export const Route = createFileRoute("/_authenticated/admin/b/$slug/offers")({
  component: OffersOverviewPage,
});
