import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Package, Ruler } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SectionSkeleton } from "@/components/ui/section-skeleton";
import { ProductPhotoPlaceholder } from "@/components/storefront/ProductPhotoPlaceholder";
import { useStorefront } from "@/lib/storefront-context";
import { fetchProductsByIds } from "@/lib/data/storefront";
import { productCover } from "@/lib/product-photo";
import { PRODUCT_PHOTO_CLASS, productCardRatio } from "@/lib/brand-templates/design-presets";
import { formatCustomFieldsList } from "@/lib/addons/custom-fields";
import { orderLineName } from "@/lib/order-line-name";
import { orderNumberLabel } from "@/lib/order-number";
import { purchaseMeasurements, receivedPurchases } from "../lib/purchase-collection";
import type { OrderRow } from "../lib/account-shared";
import { OrderAgainButton } from "./OrderAgainButton";

const PAGE_SIZE = 12;

export function PurchaseCollection({
  orders,
  loading,
  failed,
  onRetry,
  onFit,
}: {
  orders?: OrderRow[];
  loading: boolean;
  failed: boolean;
  onRetry: () => void;
  onFit?: () => void;
}) {
  const { brand, settings, lang, t } = useStorefront();
  const [page, setPage] = useState(1);
  const purchases = receivedPurchases(orders);
  const visible = purchases.slice(0, page * PAGE_SIZE);
  const ids = [...new Set(visible.map((p) => p.productId))];
  const catalog = useQuery({
    queryKey: ["purchase-collection-catalog", brand.id, ids],
    queryFn: async () => {
      const batches = Array.from({ length: Math.ceil(ids.length / 40) }, (_, i) =>
        ids.slice(i * 40, (i + 1) * 40),
      );
      return (
        await Promise.all(batches.map((batch) => fetchProductsByIds(brand.id, batch)))
      ).flat();
    },
    enabled: ids.length > 0 && !failed,
  });
  const byId = new Map(catalog.data?.map((product) => [product.id, product]));

  if (loading) return <SectionSkeleton rows={3} />;
  if (failed)
    return (
      <div role="alert" className="space-y-3">
        <p>{t("تعذر تحميل مشترياتك.", "Could not load your purchases.")}</p>
        <Button size="touch" variant="outline" onClick={onRetry}>
          {t("إعادة المحاولة", "Try again")}
        </Button>
      </div>
    );

  return (
    <section className="space-y-5 text-start">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <h2 className="font-display text-xl">{t("مجموعتي", "My collection")}</h2>
          <p className="text-sm text-muted-foreground">
            {t(
              "مشترياتك المستلمة من آخر 100 طلب. الصور من الكتالوج الحالي.",
              "Received purchases from your last 100 orders. Photos are from the current catalog.",
            )}
          </p>
        </div>
        {onFit && (
          <Button variant="outline" size="touch" onClick={onFit}>
            <Ruler aria-hidden />
            {t("قياساتي", "My fit")}
          </Button>
        )}
      </div>
      {purchases.length === 0 ? (
        <div className="rounded-xl border border-dashed p-8 text-center space-y-2">
          <Package aria-hidden className="mx-auto size-8 text-muted-foreground" />
          <p>
            {t(
              "ستظهر مشترياتك هنا بعد استلامها.",
              "Your purchases will appear here once received.",
            )}
          </p>
        </div>
      ) : (
        <>
          {catalog.isError && (
            <p role="status" className="text-sm text-muted-foreground">
              {t(
                "تعذر تحميل صور الكتالوج. سجل مشترياتك ما زال متاحًا.",
                "Catalog photos could not load. Your purchase history is still available.",
              )}
            </p>
          )}
          <div className="grid grid-cols-2 gap-4 sm:gap-6 xl:grid-cols-3">
            {visible.map(({ order, line, productId }) => {
              const product = byId.get(productId);
              const photo =
                product?.product_variants.find((v) => v.id === line.variant_id)?.image_url ||
                productCover(product);
              const name = orderLineName(
                { description: line.description.split("\n")[0], product },
                lang,
              );
              const measurements = formatCustomFieldsList(
                purchaseMeasurements(line.custom_field_values),
                lang,
              );
              const date = new Date(order.order_date).toLocaleDateString(
                lang === "ar" ? "ar-BH-u-nu-latn" : "en-BH",
              );
              return (
                <article key={`${order.id}:${line.id}`} className="min-w-0 flex flex-col gap-2">
                  <div
                    className={`${PRODUCT_PHOTO_CLASS[productCardRatio(settings)]} overflow-hidden rounded-xl bg-muted`}
                  >
                    {photo ? (
                      <img
                        src={photo}
                        alt={name}
                        loading="lazy"
                        decoding="async"
                        className="size-full object-cover"
                      />
                    ) : (
                      <ProductPhotoPlaceholder />
                    )}
                  </div>
                  <h3 className="font-medium break-words">{name}</h3>
                  <p className="text-xs text-muted-foreground">
                    {orderNumberLabel(order.invoice_number, settings)} · {date} · ×{line.quantity}
                  </p>
                  {measurements.length > 0 && (
                    <div className="rounded-lg border p-2 text-xs space-y-2">
                      <p className="font-medium">
                        {t("قياسات هذا الطلب", "Measurements on this order")}
                      </p>
                      <dl className="space-y-1">
                        {measurements.map((m, i) => (
                          <div key={i} className="flex flex-wrap justify-between gap-1">
                            <dt>{m.label}</dt>
                            <dd dir="ltr">{m.value}</dd>
                          </div>
                        ))}
                      </dl>
                    </div>
                  )}
                  {product && (
                    <div className="mt-auto grid gap-2">
                      <Button
                        asChild
                        variant="outline"
                        size="touch"
                        className="w-full whitespace-normal text-xs"
                      >
                        <Link to="/$slug/product/$id" params={{ slug: brand.slug, id: productId }}>
                          {t("عرض المنتج", "View product")}
                        </Link>
                      </Button>
                      <OrderAgainButton order={{ ...order, order_items: [line] }} />
                    </div>
                  )}
                </article>
              );
            })}
          </div>
          {visible.length < purchases.length && (
            <Button variant="outline" size="touch" onClick={() => setPage((p) => p + 1)}>
              {t("عرض المزيد", "Show more")}
            </Button>
          )}
        </>
      )}
    </section>
  );
}
