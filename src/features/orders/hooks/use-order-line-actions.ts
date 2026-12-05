import { useState, useMemo, useRef } from "react";
import { toast } from "sonner";
import { useI18n } from "@/lib/i18n";
import { resolveAllVariantAxes, variantAxisDefaultsFrom } from "@/lib/addons/addon-registry";
import type { OrderItem as Item } from "@/features/orders/types";
import {
  blankOrderItem,
  filterVariantsForSearch,
  orderLineFromVariant,
  recalcOrderItem,
} from "@/features/orders/lib/order-editor";
import type { Dispatch, SetStateAction } from "react";
import { lineSupplyFor, supplyNeedsChoice } from "@/features/orders/lib/line-supply";
import { askLineSupply } from "@/features/orders/components/LineSupplyAsk";
import type { OrderItem } from "@/features/orders/types";
import type { OrderDetailData } from "@/features/orders/hooks/use-order-detail-data";

/** A new line of quantity 1 for a variant's part of a line. */
const newOrderLine = (
  line: ReturnType<typeof orderLineFromVariant>,
  location: OrderItem["location"],
): OrderItem =>
  recalcOrderItem({
    ...line,
    quantity: 1,
    customizations: [],
    customization_total: 0,
    line_total: 0,
    location,
    custom_field_values: [],
  });

/** Adding and editing order lines: catalog search (with an out-of-stock check), barcode scan, variant pick, quantity/price edits and customizations. */
export function useOrderLineActions({
  addonDefaults,
  items,
  lang,
  productsQ,
  setItems,
  variantsQ,
}: {
  addonDefaults: ReturnType<typeof variantAxisDefaultsFrom>;
  items: OrderItem[];
  lang: ReturnType<typeof useI18n>["lang"];
  productsQ: OrderDetailData["productsQ"];
  setItems: Dispatch<SetStateAction<OrderItem[]>>;
  variantsQ: OrderDetailData["variantsQ"];
}) {
  const [outOfStockConfirmVariant, setOutOfStockConfirmVariant] = useState<any | null>(null);
  const [productSearchOpen, setProductSearchOpen] = useState(false);
  const [productSearchQuery, setProductSearchQuery] = useState("");
  const filteredVariantsForSearch = useMemo(
    () => filterVariantsForSearch(variantsQ.data ?? [], productsQ.data ?? [], productSearchQuery),
    [productSearchQuery, variantsQ.data, productsQ.data],
  );
  const axesFor = (product: Parameters<typeof resolveAllVariantAxes>[0]["product"]) =>
    resolveAllVariantAxes({ product, addonDefaults, lang: lang === "ar" ? "ar" : "en" });
  const handleSelectVariantFromModal = async (variant: any, force = false) => {
    const mainStock = Number(variant.stock_main ?? 0);
    const incStock = Number(variant.stock_incubator ?? 0);
    const fallbackStock = Number(variant.stock ?? variant.quantity ?? 0);
    const totalStock = mainStock + incStock > 0 ? mainStock + incStock : fallbackStock;
    const p = (productsQ.data ?? []).find((x: any) => x.id === variant.product_id);

    // A made-to-order piece is not out of stock: it is made (no warning, no ready stock taken).
    const madeToOrder = Boolean(p?.is_made_to_order);
    if (!force && totalStock <= 0 && !madeToOrder) {
      setOutOfStockConfirmVariant(variant);
      return;
    }

    const isAr = lang === "ar";
    const line = orderLineFromVariant(variant, p, axesFor(p));
    const variantTitle = line.description.replace(/\n/g, " — ");
    setProductSearchOpen(false);
    setProductSearchQuery("");
    const stock = { mainStock, partnerStock: incStock, madeToOrder };
    let location = lineSupplyFor(stock);
    // No ready piece in the store, and a partner shop's or one made to order would both do: ask.
    if (supplyNeedsChoice(stock)) {
      const chosen = await askLineSupply(
        { name: variantTitle, partnerStock: incStock },
        "incubator",
      );
      if (!chosen) return;
      location = chosen;
    }
    setItems((prev) => [...prev, newOrderLine(line, location)]);
    toast.success(
      isAr ? `تمت إضافة "${variantTitle}" إلى الطلب!` : `Added "${variantTitle}" to order!`,
    );
  };
  const [scannerOpen, setScannerOpen] = useState(false);
  const [cameraStreamPromise, setCameraStreamPromise] = useState<Promise<MediaStream> | null>(null);
  const cameraStreamRef = useRef<MediaStream | null>(null);
  const addItem = () => {
    setItems([...items, blankOrderItem()]);
  };
  const openBarcodeScanner = () => {
    cameraStreamRef.current?.getTracks().forEach((track) => track.stop());
    cameraStreamRef.current = null;
    /* The scanner component owns camera acquisition. Avoid opening a competing
       warm-up stream here; it prevents autofocus on several mobile browsers. */
    setCameraStreamPromise(null);
    setScannerOpen(true);
  };
  const handleScanned = (code: string) => {
    const normalizeScan = (value: unknown) =>
      String(value ?? "")
        .replace(/\p{Cc}/gu, "")
        .trim()
        .toUpperCase();
    const trimmed = normalizeScan(code);
    if (!trimmed) return;
    const variants = variantsQ.data ?? [];
    const products = productsQ.data ?? [];
    const v =
      variants.find((x: any) => normalizeScan(x.barcode) === trimmed) ??
      variants.find((x: any) => normalizeScan(x.sku) === trimmed);
    if (!v) {
      toast.error(
        lang === "ar" ? `لم يتم العثور على الباركود: ${trimmed}` : `Barcode not found: ${trimmed}`,
      );
      return;
    }
    const p = products.find((x: any) => x.id === v.product_id);
    setItems([...items, newOrderLine(orderLineFromVariant(v, p, axesFor(p)), "main")]);
    toast.success(
      lang === "ar" ? `تمت إضافة ${p?.name || "المنتج"} بنجاح!` : `Added ${p?.name || "product"}!`,
    );
  };
  const updateItem = (idx: number, patch: Partial<Item>) => {
    setItems(items.map((it, i) => (i === idx ? recalcOrderItem({ ...it, ...patch }) : it)));
  };
  const pickVariant = (idx: number, variantId: string) => {
    const v = variantsQ.data?.find((x: any) => x.id === variantId);
    const p = productsQ.data?.find((x: any) => x.id === v?.product_id);
    if (!v || !p) return;
    updateItem(idx, orderLineFromVariant(v, p, axesFor(p)));
  };
  const toggleCustom = (idx: number, c: { name: string; price_delta: number }) => {
    const it = items[idx];
    const exists = it.customizations.find((x) => x.name === c.name);
    const newCust = exists
      ? it.customizations.filter((x) => x.name !== c.name)
      : [...it.customizations, c];
    updateItem(idx, { customizations: newCust });
  };

  return {
    addItem,
    cameraStreamPromise,
    filteredVariantsForSearch,
    handleScanned,
    handleSelectVariantFromModal,
    openBarcodeScanner,
    outOfStockConfirmVariant,
    pickVariant,
    productSearchOpen,
    productSearchQuery,
    scannerOpen,
    setOutOfStockConfirmVariant,
    setProductSearchOpen,
    setProductSearchQuery,
    setScannerOpen,
    toggleCustom,
    updateItem,
  };
}
