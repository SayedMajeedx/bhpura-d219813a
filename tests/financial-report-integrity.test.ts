import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  rpc: vi.fn(),
}));
const client = { supabase: { rpc: state.rpc } };
vi.mock("@/integrations/supabase/client", () => client);
vi.mock("../src/integrations/supabase/client", () => client);
const { fetchReportingOverview, fetchReportingPeriods } =
  await import("../src/lib/reporting.functions");

const range = { from: new Date("2026-10-01T00:00:00Z"), to: new Date("2026-11-01T00:00:00Z") };
const period = {
  from: range.from.toISOString(),
  to: range.to.toISOString(),
  overview: [],
  returns: [],
  cogs: [],
  fees: [],
  incubator_summary: [],
  services: [],
};

function setup(failing?: string, code = "503") {
  state.rpc.mockImplementation(async (name: string) => {
    if (name === failing) return { error: { code, message: "read failed" }, data: null };
    if (name === "rpc_reporting_incubator_sales")
      return { error: null, data: { summary: [], timeseries: [], products: [] } };
    if (name === "rpc_reporting_periods") return { error: null, data: [period] };
    return { error: null, data: [] };
  });
}

describe("financial report integrity", () => {
  beforeEach(() => {
    state.rpc.mockReset();
    setup();
  });

  it.each([
    "rpc_reporting_overview",
    "rpc_reporting_processed_returns",
    "rpc_reporting_order_cogs",
    "rpc_reporting_processing_fees",
    "rpc_reporting_incubator_sales",
    "rpc_reporting_gift_card_services",
  ])("rejects a failed required read from %s", async (name) => {
    setup(name);
    await expect(
      fetchReportingOverview(range, "Asia/Bahrain", false, "pura"),
    ).rejects.toMatchObject({ code: "503" });
  });

  it("never invents zero cost and merges currencies when the overview RPC is missing", async () => {
    setup("rpc_reporting_overview", "PGRST202");
    await expect(
      fetchReportingOverview(range, "Asia/Bahrain", false, "pura"),
    ).rejects.toMatchObject({ code: "PGRST202" });
    expect(state.rpc.mock.calls.map(([name]) => name)).not.toContain("rpc_reporting_sales");
  });

  it("still returns an empty report on successful empty reads", async () => {
    await expect(fetchReportingOverview(range, "Asia/Bahrain", false, "pura")).resolves.toEqual([]);
    await expect(fetchReportingPeriods([range], "Asia/Bahrain", false, "pura")).resolves.toEqual([
      [],
    ]);
  });

  it("refuses to treat a missing month's figures, missing part or incorrect bounds as zero", async () => {
    for (const data of [
      [],
      [{ ...period, fees: null }],
      [{ ...period, from: "2026-10-02T00:00:00Z" }],
    ]) {
      state.rpc.mockResolvedValueOnce({ error: null, data });
      await expect(fetchReportingPeriods([range], "Asia/Bahrain", false, "pura")).rejects.toThrow(
        /Incomplete financial period/,
      );
    }
  });
});
