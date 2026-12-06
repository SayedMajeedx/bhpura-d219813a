import { describe, expect, it } from "vitest";
import { batchOutcome, batchStageMessage } from "../src/features/orders/lib/batch-stage";

const done = {
  ar: (orders: string) => `تم تحديث ${orders}`,
  en: (orders: string) => `${orders} updated`,
};
const settled = (moved: number, refused: string[]) =>
  batchOutcome([
    ...Array.from({ length: moved }, () => ({ status: "fulfilled" as const, value: {} })),
    ...refused.map((message) => ({ status: "rejected" as const, reason: new Error(message) })),
  ]);

describe("moving several orders at once", () => {
  it("counts what moved and what the database refused", () => {
    expect(settled(2, ["ORDER_UNPAID"])).toMatchObject({ moved: 2 });
    expect(settled(2, ["ORDER_UNPAID"]).refused).toHaveLength(1);
  });

  it("says success only when every order moved", () => {
    const message = batchStageMessage(settled(3, []), "en", done);
    expect(message).toEqual({ kind: "success", text: "3 orders updated" });
  });

  it("names how many were refused and why the first was", () => {
    const message = batchStageMessage(settled(2, ["ORDER_UNPAID", "ORDER_CLOSED"]), "en", done);
    expect(message.kind).toBe("warning");
    expect(message.text).toMatch(/^2 orders updated\. 2 orders not changed: /);
    expect(message.text).not.toContain("ORDER_UNPAID");
  });

  it("is an error when nothing moved, in Arabic too", () => {
    const message = batchStageMessage(settled(0, ["ORDER_CLOSED"]), "ar", done);
    expect(message.kind).toBe("error");
    expect(message.text).toMatch(/^تعذّر تغيير /);
    expect(message.text).not.toContain("ORDER_CLOSED");
  });
});

describe("the stage menu offers what the database takes", () => {
  it("offers a completed order nothing for staff, and reopening for an admin", async () => {
    const { stageMenuEntries } = await import("../src/features/orders/lib/stage-menu");
    const done = {
      fulfillment_method: "delivery",
      fulfillment_status: "COMPLETED",
      status: "completed",
    };
    const keys = (admin: boolean) =>
      stageMenuEntries(done, { workshop: false, admin }).map((entry) => entry.key);
    expect(keys(false)).toEqual(["complete"]);
    expect(keys(true)).toContain("packing");
    expect(keys(true)).not.toContain("cancel");
  });

  it("reopens a cancelled order only on hold", async () => {
    const { stageMenuEntries } = await import("../src/features/orders/lib/stage-menu");
    const cancelled = {
      fulfillment_method: "pickup",
      fulfillment_status: "CANCELLED",
      status: "cancelled",
    };
    const keys = stageMenuEntries(cancelled, { workshop: false, admin: true }).map((e) => e.key);
    expect(keys).toEqual(["hold", "cancel"]);
  });
});
