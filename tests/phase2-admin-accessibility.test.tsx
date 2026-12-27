import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { LayoutDashboard, Grid, Plus } from "lucide-react";
import { combinedLoadState, OsLoadFailedState } from "../src/components/os/os-load-failed-state";
import { OsIslandDock } from "../src/components/os/os-island-dock";
import { AdminPageAction } from "../src/components/admin/AdminPageHeader";
import { DashboardReadSection } from "../src/features/dashboard/components/DashboardReadSection";
import { DashboardCommandHeader } from "../src/components/dashboard/DashboardCommandHeader";
import { Table, TableHeader, TableRow, TableHead } from "../src/components/ui/table";

afterEach(() => vi.restoreAllMocks());

const query = (state: { isLoading?: boolean; isError?: boolean; isPaused?: boolean } = {}) => ({
  isLoading: false,
  isError: false,
  refetch: vi.fn(async () => undefined),
  ...state,
});

describe("truthful admin read states", () => {
  it("does not treat paused reads or failures as empty content, even alongside loading", () => {
    expect(combinedLoadState([query({ isPaused: true })])).toBe("failed");
    expect(combinedLoadState([query({ isLoading: true }), query({ isError: true })])).toBe(
      "failed",
    );
    const { rerender } = render(
      <DashboardReadSection
        queries={[query({ isError: true })]}
        isAr={false}
        title="Could not load stock alerts"
      >
        <p>All stock healthy</p>
      </DashboardReadSection>,
    );
    expect(screen.getByRole("alert")).toHaveTextContent("Could not load stock alerts");
    expect(screen.queryByText("All stock healthy")).toBeNull();
    rerender(
      <DashboardReadSection queries={[query()]} isAr={false} title="Could not load stock alerts">
        <p>All stock healthy</p>
      </DashboardReadSection>,
    );
    expect(screen.getByText("All stock healthy")).toBeTruthy();
  });

  it("suppresses a zero-sales claim when the figures are unknown", () => {
    const { rerender } = render(
      <DashboardCommandHeader
        lang="en"
        slug="pura"
        brandName="Pura"
        salesTransactionCount={null}
        periodLabel="30 days"
      />,
    );
    expect(screen.queryByText("No sales yet")).toBeNull();
    rerender(
      <DashboardCommandHeader
        lang="en"
        slug="pura"
        brandName="Pura"
        salesTransactionCount={0}
        periodLabel="30 days"
      />,
    );
    expect(screen.getByText("No sales yet")).toBeTruthy();
  });

  it("disables offline retry and coalesces repeated retry clicks", async () => {
    const online = vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    let resolve!: () => void;
    const q = {
      ...query({ isError: true }),
      refetch: vi.fn(
        () =>
          new Promise<void>((done) => {
            resolve = done;
          }),
      ),
    };
    render(<OsLoadFailedState isAr={false} title="Could not load orders" queries={[q]} />);
    const retry = screen.getByRole("button", { name: "Try again" });
    expect(retry).toBeDisabled();
    expect(screen.getByText("Reconnect to the internet, then try again.")).toBeTruthy();
    act(() => {
      online.mockReturnValue(true);
      window.dispatchEvent(new Event("online"));
    });
    fireEvent.click(retry);
    fireEvent.click(retry);
    expect(q.refetch).toHaveBeenCalledOnce();
    expect(retry).toHaveAttribute("aria-busy", "true");
    await act(async () => resolve());
    await waitFor(() => expect(retry).toBeEnabled());
  });
});

describe("admin navigation and controls", () => {
  it("removes hidden dock controls from keyboard navigation and describes menu expansion", () => {
    const items = [
      { id: "home", label: "Home", icon: LayoutDashboard, active: true, badge: 3 },
      { id: "more", label: "More", icon: Grid, active: true, expanded: true },
    ];
    const { rerender, container } = render(<OsIslandDock items={items} isHidden />);
    expect(container.querySelector("nav")).toHaveAttribute("inert");
    for (const button of container.querySelectorAll("button")) expect(button.tabIndex).toBe(-1);
    rerender(<OsIslandDock items={items} />);
    expect(screen.getByRole("button", { name: "Home (3)" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    const more = screen.getByRole("button", { name: "More" });
    expect(more).toHaveAttribute("aria-haspopup", "dialog");
    expect(more).toHaveAttribute("aria-expanded", "true");
    expect(more).not.toHaveAttribute("aria-current");
  });

  it("keeps busy header actions named but disabled", () => {
    const save = vi.fn();
    render(<AdminPageAction icon={Plus} label="Save changes" busy onClick={save} />);
    const button = screen.getByRole("button", { name: "Save changes" });
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute("aria-busy", "true");
    expect(button).toHaveClass("min-h-11");
    fireEvent.click(button);
    expect(save).not.toHaveBeenCalled();
  });

  it("adds a keyboard stop only when a table actually scrolls horizontally", () => {
    const { container } = render(
      <Table aria-label="Orders">
        <TableHeader>
          <TableRow>
            <TableHead>Order</TableHead>
          </TableRow>
        </TableHeader>
      </Table>,
    );
    const wrapper = container.firstElementChild as HTMLElement;
    expect(wrapper).not.toHaveAttribute("tabindex");
    expect(screen.getByRole("columnheader")).toHaveAttribute("scope", "col");
    Object.defineProperties(wrapper, {
      clientWidth: { configurable: true, value: 300 },
      scrollWidth: { configurable: true, value: 600 },
    });
    act(() => window.dispatchEvent(new Event("resize")));
    expect(screen.getByRole("region", { name: "Orders" })).toHaveAttribute("tabindex", "0");
    Object.defineProperty(wrapper, "scrollWidth", { configurable: true, value: 300 });
    act(() => window.dispatchEvent(new Event("resize")));
    expect(wrapper).not.toHaveAttribute("tabindex");
  });
});
