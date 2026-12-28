import { useState, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { returnsQueries, type ReturnPolicyRow } from "@/lib/data/returns";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { RotateCcw, AlertCircle, Loader2, Wallet, CreditCard, ArrowLeftRight } from "lucide-react";
import { toast } from "sonner";
import {
  createReturnRequest,
  calculateReturnFinancials,
  checkOrderReturnEligibility,
} from "@/lib/returns.functions";
import { formatMoney } from "@/lib/format";
import {
  RETURN_REASONS,
  type BrandReturnPolicy,
  type CompensationMethod,
  type ReturnReasonCode,
} from "@/lib/returns.types";
import { orderNumberLabel } from "@/lib/order-number";
import { useStorefront } from "@/lib/storefront-context";
import { getFriendlyErrorMessage } from "@/lib/utils";
import { countOf } from "@/lib/arabic-count";

type ReturnableLine = {
  id: string;
  product_id?: string | null;
  quantity: number;
  unit_price?: number;
  description?: string | null;
  product?: { name_ar?: string | null; name_en?: string | null };
};

interface CustomerReturnRequestModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  order: any;
  brandId: string;
  isAr: boolean;
  onSuccess: () => void;
  /**
   * How the request is sent; the signed-in shopper's own call when not given. The tracking page
   * sends it through the server, by the order's number and phone.
   */
  send?: (request: ReturnRequestParams) => ReturnType<typeof createReturnRequest>;
}

type ReturnRequestParams = Parameters<typeof createReturnRequest>[0];

interface SelectedReturnItem {
  orderItemId: string;
  quantity: number;
  maxQuantity: number;
  unitPrice: number;
  description: string;
  actionType: "return" | "exchange";
  selected: boolean;
}

/** Why a return was not taken, in the shopper's words, never a bare code. */
function returnRefusal(code: string | undefined, lang: "ar" | "en"): string {
  const ar = lang === "ar";
  const why = String(code ?? "");
  if (why.includes("RETURN_WINDOW_EXPIRED"))
    return ar ? "انتهت مدة الإرجاع لهذا الطلب." : "The return window for this order has passed.";
  if (why.includes("EXCEEDS_PURCHASED_QUANTITY"))
    return ar ? "سبق طلب إرجاع هذه القطع." : "A return was already asked for these pieces.";
  if (why.includes("ITEM_EXCLUDED") || why.includes("DISCOUNTED_ITEMS"))
    return ar
      ? "هذه القطعة لا تُرجع حسب سياسة المتجر."
      : "The store's policy does not take this piece back.";
  if (why.includes("LIMITED"))
    return ar ? "محاولات كثيرة. حاول بعد قليل." : "Too many tries. Please try again in a while.";
  return ar
    ? "تعذّر إرسال طلب الإرجاع. حاول مرة أخرى أو تواصل مع المتجر."
    : "The return could not be sent. Try again or contact the store.";
}

/** The policy with its JSON lists narrowed to the shared return types. */
const asReturnPolicy = (row: ReturnPolicyRow | null) => row as BrandReturnPolicy | null;

export function CustomerReturnRequestModal({
  open,
  onOpenChange,
  order,
  brandId,
  isAr,
  onSuccess,
  send = createReturnRequest,
}: CustomerReturnRequestModalProps) {
  // What the order was placed in: a return is worked out in the order's own currency.
  const currency: string = order?.currency || "BHD";
  const { settings } = useStorefront();
  const [reasonCode, setReasonCode] = useState<ReturnReasonCode>("size_fit");
  const [reasonDetails, setReasonDetails] = useState("");
  const [preferredCompensation, setPreferredCompensation] =
    useState<CompensationMethod>("refund_original");
  const [submitting, setSubmitting] = useState(false);

  // Fetch brand return policy
  const { data: policy, isPending } = useQuery({
    ...returnsQueries.policy(brandId),
    select: asReturnPolicy,
    enabled: open && !!brandId,
  });

  // Check eligibility
  const eligibility = checkOrderReturnEligibility(
    order || { created_at: new Date().toISOString(), status: "paid" },
    policy,
    isAr,
  );

  // Initialize selectable items
  const [items, setItems] = useState<SelectedReturnItem[]>([]);

  useEffect(() => {
    if (open) {
      setReasonCode("size_fit");
      setReasonDetails("");
      setPreferredCompensation("refund_original");
    }
  }, [open]);

  // Sync items when order or modal open state changes
  useEffect(() => {
    if (open && order?.order_items) {
      setItems(
        order.order_items
          .filter(
            (it: ReturnableLine) =>
              !it.product_id || !policy?.excluded_product_ids?.includes(it.product_id),
          )
          .map((it: ReturnableLine) => ({
            orderItemId: it.id,
            quantity: it.quantity,
            maxQuantity: it.quantity,
            unitPrice: Number(it.unit_price || 0),
            description: it.description || it.product?.name_ar || it.product?.name_en || "Product",
            actionType: "return",
            selected: false,
          })),
      );
    }
  }, [open, order, policy]);

  const allowedMethods = policy?.allowed_compensation_methods ?? [];
  const selectedMethod = allowedMethods.includes(preferredCompensation)
    ? preferredCompensation
    : allowedMethods[0];
  const selectedItems = items.filter((i) => i.selected && i.quantity > 0);

  const financials = calculateReturnFinancials({
    items: selectedItems.map((i) => ({ unitPrice: i.unitPrice, quantity: i.quantity })),
    order: {
      subtotal: Number(order?.subtotal || order?.total || 0),
      discount: Number(order?.discount || 0),
      taxAmount: Number(order?.tax_amount || 0),
      total: Number(order?.total || 0),
    },
    policy: policy || undefined,
  });

  const handleToggleItem = (index: number) => {
    const next = [...items];
    next[index].selected = !next[index].selected;
    setItems(next);
  };

  const handleUpdateItemQty = (index: number, qty: number) => {
    const next = [...items];
    const clamped = Math.max(1, Math.min(next[index].maxQuantity, qty));
    next[index].quantity = clamped;
    setItems(next);
  };

  const handleSubmit = async () => {
    if (submitting || !eligibility.eligible || !selectedMethod) return;
    if (selectedItems.length === 0) {
      toast.error(
        isAr ? "يرجى تحديد قطعة واحدة على الأقل للإرجاع" : "Please select at least one item",
      );
      return;
    }

    setSubmitting(true);
    try {
      const res = await send({
        brandId,
        orderId: order.id,
        requestedBy: "customer",
        reason: isAr ? RETURN_REASONS[reasonCode]?.labelAr : RETURN_REASONS[reasonCode]?.labelEn,
        reasonDetails: reasonDetails.trim() || undefined,
        preferredCompensation: selectedMethod,
        items: selectedItems.map((i) => ({
          order_item_id: i.orderItemId,
          quantity: i.quantity,
          action_type: i.actionType,
        })),
      });

      if (!res.success) {
        toast.error(returnRefusal(res.error, isAr ? "ar" : "en"));
        return;
      }

      toast.success(
        isAr
          ? `تم استلام طلب الإرجاع رقم ${res.returnNumber} وسيقوم الفريق بمراجعته`
          : `Return request ${res.returnNumber} submitted successfully`,
      );
      onSuccess();
      onOpenChange(false);
    } catch (err: any) {
      toast.error(getFriendlyErrorMessage(err, "Error submitting return request"));
    } finally {
      setSubmitting(false);
    }
  };

  if (!order) return null;

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!submitting) onOpenChange(next);
      }}
    >
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base font-bold">
            <RotateCcw className="h-5 w-5 text-primary" />
            {isAr
              ? `تقديم طلب إرجاع / استبدال (فاتورة ${orderNumberLabel(order.invoice_number, settings)})`
              : `Request Return / Exchange (Invoice ${orderNumberLabel(order.invoice_number, settings)})`}
          </DialogTitle>
        </DialogHeader>

        {isPending ? (
          <p role="status" className="text-sm text-muted-foreground">
            {isAr ? "جاري تحميل سياسة الإرجاع" : "Loading return policy"}
          </p>
        ) : !eligibility.eligible ? (
          <div className="p-4 rounded-xl border border-destructive/20 bg-destructive/5 space-y-2 text-xs">
            <div className="flex items-center gap-2 text-destructive font-bold">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>
                {isAr ? "الطلب غير مؤهل لتقديم طلب إرجاع" : "Order Not Eligible for Return"}
              </span>
            </div>
            <p className="text-muted-foreground">{eligibility.reason}</p>
          </div>
        ) : (
          <div className="space-y-4 py-2">
            {/* Policy notice banner */}
            <div className="p-3 rounded-lg border border-border bg-muted/30 text-xs text-muted-foreground flex items-center justify-between">
              <span>
                {isAr
                  ? `فترة السماح: ${countOf(policy?.return_window_days ?? 14, "day", "ar")} من الاستلام`
                  : `Return window: ${countOf(policy?.return_window_days ?? 14, "day", "en")} from delivery`}
              </span>
              {policy?.customer_shipping_fee_borne_by === "customer" &&
                Number(policy.return_shipping_fee) > 0 && (
                  <span className="font-mono">
                    {isAr ? "رسوم الشحن:" : "Shipping Fee:"}{" "}
                    {formatMoney(
                      Number(policy.return_shipping_fee),
                      currency,
                      isAr ? "ar-BH-u-nu-latn" : "en-US",
                    )}
                  </span>
                )}
            </div>

            {/* Select items */}
            <div className="space-y-2">
              <Label className="text-xs font-semibold text-foreground">
                {isAr
                  ? "اختر القطع المراد إرجاعها أو استبدالها"
                  : "Select Items to Return or Exchange"}
              </Label>
              <div className="space-y-2 max-h-48 overflow-y-auto pe-1">
                {items.map((item, idx) => (
                  <div
                    key={item.orderItemId}
                    className={`p-3 rounded-lg border text-xs flex items-center justify-between gap-3 transition-colors ${
                      item.selected
                        ? "border-primary/40 bg-primary/5"
                        : "border-border bg-background opacity-60"
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <input
                        type="checkbox"
                        checked={item.selected}
                        disabled={submitting}
                        aria-label={item.description}
                        onChange={() => handleToggleItem(idx)}
                        className="rounded border-border text-primary focus:ring-primary h-4 w-4"
                      />
                      <div>
                        <h4 className="font-bold text-foreground">{item.description}</h4>
                        <span className="text-xs font-mono text-muted-foreground">
                          {formatMoney(
                            item.unitPrice,
                            currency,
                            isAr ? "ar-BH-u-nu-latn" : "en-US",
                          )}
                        </span>
                      </div>
                    </div>

                    {item.selected && (
                      <div className="flex items-center gap-2">
                        <Label className="text-xs text-muted-foreground">
                          {isAr ? "الكمية:" : "Qty:"}
                        </Label>
                        <Input
                          type="number"
                          aria-label={`${isAr ? "الكمية" : "Quantity"}: ${item.description}`}
                          disabled={submitting}
                          min={1}
                          max={item.maxQuantity}
                          value={item.quantity}
                          onChange={(e) =>
                            handleUpdateItemQty(idx, parseInt(e.target.value, 10) || 1)
                          }
                          className="h-7 w-16 text-xs font-mono"
                        />
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>

            {/* Reason */}
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold text-foreground">
                {isAr ? "سبب الإرجاع" : "Reason for Return"}
              </Label>
              <Select
                value={reasonCode}
                onValueChange={(val) => setReasonCode(val as ReturnReasonCode)}
              >
                <SelectTrigger className="h-9 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {(Object.keys(RETURN_REASONS) as ReturnReasonCode[]).map((r) => (
                    <SelectItem key={r} value={r} className="text-xs">
                      {isAr ? RETURN_REASONS[r].labelAr : RETURN_REASONS[r].labelEn}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* Reason details */}
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold text-foreground">
                {isAr ? "تفاصيل إضافية (اختياري)" : "Additional Details (Optional)"}
              </Label>
              <Textarea
                placeholder={
                  isAr
                    ? "يرجى ذكر أي ملاحظات إضافية حول سبب الإرجاع لمساعدتنا في خدمتك بشكل أفضل..."
                    : "Please describe the issue in more detail..."
                }
                maxLength={1000}
                disabled={submitting}
                value={reasonDetails}
                onChange={(e) => setReasonDetails(e.target.value)}
                className="text-xs min-h-[60px]"
              />
            </div>

            {/* Preferred Compensation */}
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold text-foreground">
                {isAr ? "طريقة التعويض المفضلة" : "Preferred Compensation"}
              </Label>
              <div className="grid grid-cols-3 gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={submitting || !allowedMethods.includes("refund_original")}
                  onClick={() => setPreferredCompensation("refund_original")}
                  className={
                    selectedMethod === "refund_original"
                      ? "h-9 text-xs font-semibold bg-primary/10 border-primary/30 text-primary"
                      : "h-9 text-xs border-border text-muted-foreground"
                  }
                >
                  <CreditCard className="h-3.5 w-3.5 me-1" />
                  {isAr ? "استرداد مالي" : "Refund"}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={submitting || !allowedMethods.includes("store_credit")}
                  onClick={() => setPreferredCompensation("store_credit")}
                  className={
                    selectedMethod === "store_credit"
                      ? "h-9 text-xs font-semibold bg-primary/10 border-primary/30 text-primary"
                      : "h-9 text-xs border-border text-muted-foreground"
                  }
                >
                  <Wallet className="h-3.5 w-3.5 me-1" />
                  {isAr ? "رصيد متجر" : "Store Credit"}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={submitting || !allowedMethods.includes("exchange")}
                  onClick={() => setPreferredCompensation("exchange")}
                  className={
                    selectedMethod === "exchange"
                      ? "h-9 text-xs font-semibold bg-primary/10 border-primary/30 text-primary"
                      : "h-9 text-xs border-border text-muted-foreground"
                  }
                >
                  <ArrowLeftRight className="h-3.5 w-3.5 me-1" />
                  {isAr ? "استبدال" : "Exchange"}
                </Button>
              </div>
            </div>

            {/* Live Financial Breakdown */}
            <div className="p-3 rounded-lg border border-border bg-muted/20 text-xs space-y-1.5 font-mono">
              <div className="flex items-center justify-between text-muted-foreground">
                <span>{isAr ? "قيمة المنتجات المحددة:" : "Items Subtotal:"}</span>
                <span>
                  {formatMoney(
                    financials.totalItemRefund,
                    currency,
                    isAr ? "ar-BH-u-nu-latn" : "en-US",
                  )}
                </span>
              </div>
              {financials.proRatedDiscount > 0 && (
                <div className="flex items-center justify-between text-muted-foreground">
                  <span>{isAr ? "خصم مستقطع:" : "Discount Deducted:"}</span>
                  <span className="text-destructive">
                    -
                    {formatMoney(
                      financials.proRatedDiscount,
                      currency,
                      isAr ? "ar-BH-u-nu-latn" : "en-US",
                    )}
                  </span>
                </div>
              )}
              {financials.returnFee > 0 && (
                <div className="flex items-center justify-between text-muted-foreground">
                  <span>{isAr ? "رسوم الشحن:" : "Return Fee:"}</span>
                  <span className="text-destructive">
                    -
                    {formatMoney(
                      financials.returnFee,
                      currency,
                      isAr ? "ar-BH-u-nu-latn" : "en-US",
                    )}
                  </span>
                </div>
              )}
              <div className="pt-1.5 border-t border-border flex items-center justify-between font-bold text-sm text-foreground">
                <span>{isAr ? "صافي المستحق المقدر:" : "Estimated Refund:"}</span>
                <span className="text-emerald-600 dark:text-emerald-400">
                  {formatMoney(
                    financials.netRefundAmount,
                    currency,
                    isAr ? "ar-BH-u-nu-latn" : "en-US",
                  )}
                </span>
              </div>
            </div>
          </div>
        )}

        <DialogFooter className="gap-2 sm:gap-0">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onOpenChange(false)}
            disabled={submitting}
            className="h-9 text-xs"
          >
            {isAr ? "إلغاء" : "Cancel"}
          </Button>
          {eligibility.eligible && (
            <Button
              type="button"
              variant="default"
              size="sm"
              onClick={handleSubmit}
              disabled={submitting || !selectedMethod || selectedItems.length === 0}
              className="h-9 text-xs gap-1.5 bg-primary text-primary-foreground hover:bg-primary/90"
            >
              {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              {isAr ? "إرسال طلب الإرجاع" : "Submit Return Request"}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
