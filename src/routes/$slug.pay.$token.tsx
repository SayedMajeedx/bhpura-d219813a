import { useEffect } from "react";
import { createFileRoute, notFound, type ErrorComponentProps } from "@tanstack/react-router";
import { OrderPaymentPage } from "@/features/order-payment/components/OrderPaymentPage";
import { PaymentLinkProblem } from "@/features/order-payment/components/PaymentLinkProblem";
import { getOrderPayment } from "@/lib/order-payment-link.functions";
import { isInvoiceToken } from "@/lib/invoice-head";

/** An order's payment page, opened by the link staff send (`payOrderAddress`). Private. */
export const Route = createFileRoute("/$slug/pay/$token")({
  loader: async ({ params }) => {
    if (!isInvoiceToken(params.token)) throw notFound();
    const payment = await getOrderPayment({ data: { slug: params.slug, token: params.token } });
    if (!payment) throw notFound();
    return payment;
  },
  head: () => ({ meta: [{ name: "robots", content: "noindex" }] }),
  component: OrderPaymentRoute,
  // Inside the store: the layout's own screen says the store does not exist.
  notFoundComponent: () => <PaymentLinkProblem reason="broken" />,
  errorComponent: OrderPaymentFailed,
});

function OrderPaymentFailed({ error }: ErrorComponentProps) {
  useEffect(() => console.error("[order payment] could not be read", error), [error]);
  return <PaymentLinkProblem reason="failed" />;
}

function OrderPaymentRoute() {
  return <OrderPaymentPage payment={Route.useLoaderData()} token={Route.useParams().token} />;
}
