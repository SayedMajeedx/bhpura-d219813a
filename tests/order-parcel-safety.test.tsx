import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Order } from "../src/features/orders/types";
import type { Parcel } from "../src/features/orders/lib/parcels";

const mocks = vi.hoisted(() => ({
  read: vi.fn(),
  log: vi.fn(),
  remove: vi.fn(),
  correct: vi.fn(),
  refresh: vi.fn(),
}));

vi.mock("@/lib/data/orders", () => ({
  parcelKeys: { forOrder: (b: string, o: string) => ["parcels", b, o] },
  parcelQueries: {
    forOrder: (b: string, o: string, enabled: boolean) => ({
      queryKey: ["parcels", b, o],
      queryFn: mocks.read,
      enabled,
      retry: false,
      staleTime: Infinity,
    }),
  },
  removeOrderParcel: mocks.remove,
  correctParcelTracking: mocks.correct,
  invalidateOrders: mocks.refresh,
}));
vi.mock("@/lib/data/business-settings", () => ({
  businessSettingsQueries: {
    detail: () => ({
      queryKey: ["settings"],
      queryFn: async () => ({ currency: "BHD" }),
    }),
  },
}));
vi.mock("@/lib/data/activity-logs", () => ({
  activityLogsQueries: {
    forOrder: () => ({ queryKey: ["logs"], queryFn: async () => [] }),
  },
  invalidateActivityLogs: mocks.refresh,
}));
vi.mock("@/lib/activity-log", () => ({ logActivity: mocks.log }));
vi.mock("@/features/orders/components/ParcelDialog", () => ({
  ParcelDialog: () => null,
}));
vi.mock("@/components/ui/confirm-dialog", () => ({ confirmDialog: async () => true }));

vi.mock("../src/lib/data/orders", () => ({
  parcelKeys: { forOrder: (b: string, o: string) => ["parcels", b, o] },
  parcelQueries: {
    forOrder: (b: string, o: string, enabled: boolean) => ({
      queryKey: ["parcels", b, o],
      queryFn: mocks.read,
      enabled,
      retry: false,
      staleTime: Infinity,
    }),
  },
  removeOrderParcel: mocks.remove,
  correctParcelTracking: mocks.correct,
  invalidateOrders: mocks.refresh,
}));
vi.mock("../src/lib/data/business-settings", () => ({
  businessSettingsQueries: {
    detail: () => ({
      queryKey: ["settings"],
      queryFn: async () => ({ currency: "BHD" }),
    }),
  },
}));
vi.mock("../src/lib/data/activity-logs", () => ({
  activityLogsQueries: {
    forOrder: () => ({ queryKey: ["logs"], queryFn: async () => [] }),
  },
  invalidateActivityLogs: mocks.refresh,
}));
vi.mock("../src/lib/activity-log", () => ({ logActivity: mocks.log }));
vi.mock("../src/features/orders/components/ParcelDialog", () => ({
  ParcelDialog: () => null,
}));
vi.mock("../src/components/ui/confirm-dialog", () => ({ confirmDialog: async () => true }));

import { OrderParcelsCard } from "../src/features/orders/components/OrderParcelsCard";
import { CustomerUpdateCard } from "../src/features/orders/components/CustomerUpdateCard";

const order = {
  id: "11111111-1111-4111-8111-111111111111",
  invoice_number: 7,
  fulfillment_method: "delivery",
  status: "confirmed",
  fulfillment_status: "PACKING",
  payment_status: "paid",
  customer_phone_snapshot: "+97339950000",
  customer_name_snapshot: "Test",
  order_items: [{ id: "line", quantity: 2, description: "Abaya" }],
} as unknown as Order;
const parcel: Parcel = {
  id: "p1",
  number: 1,
  carrier: "Aramex",
  trackingNumber: "TEST",
  trackingUrl: null,
  createdAt: "2026-12-25T10:00:00Z",
  lines: [{ orderItemId: "line", quantity: 1 }],
};

function show(currentOrder = order) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });
  render(
    <QueryClientProvider client={client}>
      <OrderParcelsCard order={currentOrder} brandId="brand" lang="en" onChanged={mocks.refresh} />
      <CustomerUpdateCard
        order={currentOrder}
        brand={{ id: "brand", slug: "test", name_en: "Test" }}
        lang="en"
      />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe("parcel dispatch safety", () => {
  it("does not offer dispatch or a misleading update when reading parcels fails", async () => {
    mocks.read.mockRejectedValue(new Error("offline"));
    show();
    expect(await screen.findByText(/Could not verify parcels/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Add a parcel" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "WhatsApp" })).toBeDisabled();
    mocks.read.mockResolvedValue([]);
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(await screen.findByRole("button", { name: "Add a parcel" })).toBeEnabled();
    await waitFor(() => expect(screen.getByRole("button", { name: "WhatsApp" })).toBeEnabled());
  });

  it("keeps dispatched history read-only while permitting remaining parcels", async () => {
    mocks.read.mockResolvedValue([parcel]);
    show({ ...order, fulfillment_status: "SHIPPED", status: "shipped" });
    expect(await screen.findByRole("button", { name: "Another parcel" })).toBeEnabled();
    expect(screen.queryByRole("button", { name: /Take off/ })).not.toBeInTheDocument();
  });

  it("puts a mistyped tracking number right after the parcel left", async () => {
    mocks.read.mockResolvedValue([parcel]);
    mocks.correct.mockResolvedValue(undefined);
    show({ ...order, fulfillment_status: "SHIPPED", status: "shipped" });
    fireEvent.click(await screen.findByRole("button", { name: /Correct the tracking of/ }));
    const save = await screen.findByRole("button", { name: "Save" });
    expect(save).toBeDisabled();
    fireEvent.change(screen.getByLabelText("Tracking number"), { target: { value: "AX999" } });
    fireEvent.click(save);
    await waitFor(() =>
      expect(mocks.correct).toHaveBeenCalledWith({
        parcelId: "p1",
        carrier: "Aramex",
        trackingNumber: "AX999",
        trackingUrl: "",
      }),
    );
  });

  it("shows recorded partial progress and drafts only a partial-dispatch update", async () => {
    mocks.read.mockResolvedValue([parcel]);
    const open = vi.spyOn(window, "open").mockReturnValue(null);
    try {
      show();
      expect(await screen.findByText(/1 of 2 recorded as dispatched/)).toBeInTheDocument();
      expect(screen.getByText(/Part of the order dispatched/)).toBeInTheDocument();
      fireEvent.click(screen.getByRole("button", { name: "WhatsApp" }));
      expect(decodeURIComponent(String(open.mock.calls[0][0]))).toContain("Part of your order");
      expect(decodeURIComponent(String(open.mock.calls[0][0]))).toContain("TEST");
      expect(mocks.log).toHaveBeenCalledWith(
        expect.objectContaining({
          metadata: { kind: "partial_dispatch", parcelSignature: "p1:TEST" },
        }),
      );
    } finally {
      open.mockRestore();
    }
  });
});
