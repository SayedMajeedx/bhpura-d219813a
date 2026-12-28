import { render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { describe, expect, it, vi } from "vitest";
import { plainAnswer } from "../src/features/finance-reports/lib/plain-answer";

// Reports opens on one plain answer (the ease-of-use review of 2026-11-28): what was sold, what
// was made after recorded costs, what is owed to the store and what it owes its suppliers, in
// sentences, from the overview's own figures.

const money = (value: number) => `BHD ${value.toFixed(3)}`;
const base = {
  netSales: 1200,
  profit: 300,
  costsMissing: false,
  owedToStore: 0,
  owedToSuppliers: null,
};

describe("the plain answer", () => {
  it("says what was sold and made, and what is owed each way", () => {
    expect(
      plainAnswer({ ...base, owedToStore: 75, owedToSuppliers: 410 }, "en", money).map(
        (line) => line.text,
      ),
    ).toEqual([
      "You sold BHD 1200.000 net in this period.",
      "You made BHD 300.000 after recorded costs.",
      "Customers and partner shops still owe you BHD 75.000.",
      "Today you owe suppliers BHD 410.000.",
    ]);
  });

  it("says a loss as a loss, and warns when costs are missing", () => {
    const [, made] = plainAnswer({ ...base, profit: -50, costsMissing: true }, "en", money);
    expect(made.tone).toBe("loss");
    expect(made.text).toBe(
      "You lost BHD 50.000 after recorded costs. Some pieces have no recorded cost, so profit may be overstated.",
    );
  });

  it("explains a negative net sales period instead of saying nothing was sold", () => {
    expect(plainAnswer({ ...base, netSales: -30, profit: -18 }, "en", money)[0].text).toBe(
      "Net sales were negative by BHD 30.000 after returns.",
    );
  });

  it("says nothing it has no figure for, in Arabic too", () => {
    const lines = plainAnswer({ ...base, netSales: 0, profit: 0, owedToSuppliers: 0 }, "ar", money);
    expect(lines.map((line) => line.text)).toEqual(["لم تبع شيئاً في هذه الفترة."]);
  });
});

const supplierMock = vi.hoisted(() => () => ({
  supplierOrderQueries: {
    list: () => ({
      queryKey: ["supplier-orders"],
      queryFn: async () => [
        {
          status: "ordered",
          total_amount: 410,
          paid_amount: 0,
          expected_date: null,
          items: [],
        },
      ],
    }),
  },
}));
vi.mock("../src/lib/data/supplier-orders", supplierMock);
vi.mock("@/lib/data/supplier-orders", supplierMock);
vi.mock("@tanstack/react-router", () => ({
  Link: ({ children }: { children: React.ReactNode }) => <a href="#">{children}</a>,
}));

const { PlainAnswer } = await import("../src/components/reports/PlainAnswer");

describe("the answer at the top of Reports", () => {
  it("reads the overview's figures and today's supplier balance", async () => {
    render(
      <QueryClientProvider client={new QueryClient()}>
        <PlainAnswer
          data={{ store_net_sales: 900, owed_by_customers: 40 } as never}
          brandId="b1"
          slug="pura"
          lang="en"
          currency="BHD"
          stock
        />
      </QueryClientProvider>,
    );
    expect(screen.getByText(/You sold/)).toBeTruthy();
    expect(screen.getByText(/still owe you/)).toBeTruthy();
    expect(await screen.findByText(/Today you owe suppliers/)).toBeTruthy();
    expect(screen.getByText("Monthly statement")).toBeTruthy();
  });
});
