import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import type { OrderDetail } from "../src/lib/data/orders";
import {
  batchPrintPlan,
  printSelection,
  readPrintSelection,
  printSkip,
  PRINT_TOGETHER_MAX,
} from "../src/features/orders/lib/batch-print";
import { thermalReceiptsHtml } from "../src/lib/thermal-print";
import { thermalReceiptArgs, savedReceiptTotals } from "../src/features/orders/lib/thermal-receipt";
import { orderItemFromRow } from "../src/features/orders/lib/order-editor";
import { BatchPrintReview } from "../src/features/orders/components/BatchPrintReview";

const order = (id: string, patch: Partial<OrderDetail> = {}) =>
  ({
    id,
    brand_id: "brand",
    invoice_number: Number(id),
    status: "confirmed",
    fulfillment_status: "PACKING",
    fulfillment_method: "delivery",
    payment_status: "paid",
    order_items: [{ id: "line", quantity: 1 }],
    ...patch,
  }) as OrderDetail;

describe("batch printing", () => {
  it("accounts for every selected order; never reads hidden or mismatched rows", async () => {
    const selection = printSelection(
      [order("2"), order("1"), order("3"), order("4"), order("5")],
      new Set(["1", "2", "3", "4", "5", "6"]),
    );
    const read = vi.fn(async (_brand: string, id: string) => {
      if (id === "1") throw new Error("offline");
      if (id === "3") return order(id, { fulfillment_method: "digital" });
      if (id === "4") return order(id, { brand_id: "other" });
      if (id === "5") return order(id, { status: "cancelled" });
      return order(id);
    });
    const reads = await readPrintSelection("brand", selection, read);
    expect(read.mock.calls.map((call) => call[1])).toEqual(["2", "1", "3", "4", "5"]);
    const plan = batchPrintPlan(reads, "delivery_notes", (o) => o.id);
    expect(plan.documents).toEqual(["2"]);
    expect(plan.entries.map(({ id, skip }) => [id, skip])).toEqual([
      ["2", undefined],
      ["1", "unavailable"],
      ["3", "not_physical"],
      ["4", "unavailable"],
      ["5", "closed"],
      ["6", "filtered"],
    ]);
  });

  it("blocks drafts, closed, empty/invalid items and work already shipped", () => {
    expect(printSkip(order("1", { status: "draft" }), "delivery_notes")).toBe("draft");
    expect(printSkip(order("1", { payment_status: "refunded" }), "delivery_notes")).toBe("closed");
    expect(printSkip(order("1", { order_items: [] }), "delivery_notes")).toBe("no_items");
    expect(printSkip(order("1", { fulfillment_method: "appointment" }), "job_sheets")).toBe(
      "not_physical",
    );
    expect(printSkip(order("1", { fulfillment_status: "SHIPPED" }), "job_sheets")).toBe(
      "no_workshop",
    );
    expect(
      printSkip(order("1", { fulfillment_status: "SHIPPED" }), "delivery_notes"),
    ).toBeUndefined();
    expect(
      batchPrintPlan(
        [{ selection: { id: "1", visible: true }, order: order("1") }],
        "job_sheets",
        () => null,
      ).entries[0].skip,
    ).toBe("no_workshop");
  });

  it("reprints completed sales with their stored receipt amounts and number format, never a new template", () => {
    const old = order("7", {
      status: "completed",
      fulfillment_method: "appointment",
      currency: "BHD",
      order_date: "2026-12-25",
      subtotal: 31,
      discount: 3,
      tax_amount: 1,
      tax_rate: 10,
      shipping: 2,
      total: 31,
      order_items: [
        {
          id: "line",
          description: "Item <b>one</b>",
          quantity: 1,
          unit_price: 31,
          line_total: 31,
          customization_total: 0,
        },
      ] as OrderDetail["order_items"],
    });
    expect(printSkip(old, "thermal_receipts")).toBeUndefined();
    expect(printSkip({ ...old, total: null } as unknown as OrderDetail, "thermal_receipts")).toBe(
      "invalid_totals",
    );
    expect(printSkip({ ...old, status: "cancelled" }, "thermal_receipts")).toBe("closed");
    const settings = {
      business_name: "Pura",
      footer_note: "Thanks",
      order_number_prefix: "PL-",
      order_number_digits: 4,
    };
    const prepare = (o: OrderDetail) =>
      thermalReceiptArgs({
        order: o,
        items: o.order_items.map(orderItemFromRow),
        t: (key: string) => key,
        lang: "en",
        settings,
        products: [],
        brandAddons: [],
        storeVertical: null,
        totals: savedReceiptTotals(o)!,
        currency: o.currency,
      });
    const first = prepare(old);
    expect(first).toMatchObject({
      subtotal: 31,
      discount: 3,
      taxAmount: 1,
      shipping: 2,
      total: 31,
    });
    const html = thermalReceiptsHtml([first, prepare({ ...old, invoice_number: 8 })]);
    expect(html.match(/class="receipt"/g)).toHaveLength(2);
    expect(html).toContain("PL-0007");
    expect(html).toContain("PL-0008");
    expect(html).toContain("Item &lt;b&gt;one&lt;/b&gt;");
    expect(html.match(/window\.print\(\)/g)).toHaveLength(1);
  });

  it("bounds the read limit and reads only five orders concurrently", async () => {
    let active = 0;
    let peak = 0;
    const read = vi.fn(async (_brand: string, id: string) => {
      active++;
      peak = Math.max(peak, active);
      await Promise.resolve();
      active--;
      return order(id);
    });
    const selection = Array.from({ length: PRINT_TOGETHER_MAX }, (_, i) => ({
      id: String(i + 1),
      visible: true,
    }));
    expect(await readPrintSelection("brand", selection, read)).toHaveLength(50);
    expect(peak).toBe(5);
    await expect(
      readPrintSelection("brand", [...selection, { id: "51", visible: true }], read),
    ).rejects.toThrow("limit");
    expect(read).toHaveBeenCalledTimes(50);
  });

  it("shows exact readiness, skipped reasons and formatted order numbers before printing", () => {
    const onPrint = vi.fn();
    const onClose = vi.fn();
    render(
      <BatchPrintReview
        lang="en"
        onPrint={onPrint}
        onClose={onClose}
        prepared={{
          kind: "delivery_notes",
          brandId: "brand",
          html: "",
          numberFormat: { order_number_prefix: "PL-", order_number_digits: 4 },
          entries: [
            { id: "1", invoiceNumber: 1, visible: true },
            { id: "2", invoiceNumber: 2, visible: true, skip: "closed" },
          ],
        }}
      />,
    );
    expect(screen.getByText("1 ready · 1 skipped")).toBeInTheDocument();
    expect(screen.getByText("PL-0001")).toBeInTheDocument();
    expect(screen.getByText("Closed or cancelled order")).toBeInTheDocument();
    expect(onPrint).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Print documents (1)" }));
    expect(onPrint).toHaveBeenCalledOnce();
  });
  it("does not offer a print when nothing is eligible", () => {
    render(
      <BatchPrintReview
        lang="en"
        onPrint={vi.fn()}
        onClose={vi.fn()}
        prepared={{
          kind: "job_sheets",
          brandId: "brand",
          html: "",
          numberFormat: null,
          entries: [{ id: "1", visible: false, skip: "filtered" }],
        }}
      />,
    );
    expect(screen.getByRole("button", { name: "Print documents (0)" })).toBeDisabled();
    expect(screen.getByText("Outside the current filtered list")).toBeInTheDocument();
  });
});
