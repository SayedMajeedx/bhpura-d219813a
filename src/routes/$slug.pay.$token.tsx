import { createFileRoute, notFound } from "@tanstack/react-router";
import { OrderPaymentPage } from "@/features/order-payment/components/OrderPaymentPage";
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
});

function OrderPaymentRoute() {
  return <OrderPaymentPage payment={Route.useLoaderData()} token={Route.useParams().token} />;
}
