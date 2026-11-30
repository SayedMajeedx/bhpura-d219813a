import { fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { describe, expect, it, vi } from "vitest";
import {
  productFormFrom,
  type ProductFormErrors,
} from "../src/features/inventory/lib/product-form";

// The product editor, essentials first (the ease-of-use review of 2026-11-28): the first tab held
// some fifteen sections and the photos were a tab of their own. A product's name, photos, price,
// how it is sold, its category and whether it shows are in view; the rest opens on demand, and a
// fold holding a field the save stopped on opens by itself.

vi.mock("../src/components/responsive-media", () => ({
  OptimizedVideo: () => <div />,
  ResponsiveImage: () => <img alt="" />,
}));
vi.mock("@/components/responsive-media", () => ({
  OptimizedVideo: () => <div />,
  ResponsiveImage: () => <img alt="" />,
}));
const saleMock = vi.hoisted(() => () => ({ SaleModeSection: () => <p>how it is sold</p> }));
vi.mock("../src/features/inventory/components/SaleModeSection", saleMock);
vi.mock("@/features/inventory/components/SaleModeSection", saleMock);
const costMock = vi.hoisted(() => () => ({ ProductCostField: () => <p>cost field</p> }));
vi.mock("../src/features/inventory/components/ProductCostField", costMock);
vi.mock("@/features/inventory/components/ProductCostField", costMock);
const offSaleMock = vi.hoisted(() => () => ({ ProductOffSaleField: () => <p>off sale</p> }));
vi.mock("../src/features/inventory/components/ProductOffSaleField", offSaleMock);
vi.mock("@/features/inventory/components/ProductOffSaleField", offSaleMock);
const seoMock = vi.hoisted(() => () => ({ ProductSeoFields: () => <p>google listing</p> }));
vi.mock("../src/features/inventory/components/ProductSeoFields", seoMock);
vi.mock("@/features/inventory/components/ProductSeoFields", seoMock);

const { ProductBasicTab } = await import("../src/features/inventory/components/ProductBasicTab");
const { I18nProvider } = await import("../src/lib/i18n");

const product = { id: "p1", name_en: "Ghusn", item_kind: "product" } as never;

function show(errors: ProductFormErrors = {}) {
  const form = productFormFrom(product);
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <I18nProvider>
        <ProductBasicTab
          t={(key: string) => key}
          isAr={false}
          brandId="b1"
          product={product}
          storeProfile={null as never}
          addonAxisDefaults={{} as never}
          categoriesQ={{ data: [] } as never}
          sizeGuidesQ={{ data: [] } as never}
          form={form}
          setForm={vi.fn()}
          errors={errors}
          setErrors={vi.fn()}
          advancedOpen={false}
          setAdvancedOpen={vi.fn()}
          showExtraAxes={false}
          setShowExtraAxes={vi.fn()}
          media={{
            uploading: false,
            handleFilesPicked: async () => undefined,
            photoProgress: null,
            removeMedia: vi.fn(),
            moveMedia: vi.fn(),
          }}
        />
      </I18nProvider>
    </QueryClientProvider>,
  );
}

describe("the product editor's first screen", () => {
  it("shows the essentials, the photos among them, and folds the rest", () => {
    show();
    expect(screen.getByText("Photos and videos")).toBeTruthy();
    expect(screen.getByText(/Base Price/)).toBeTruthy();
    expect(screen.getByText("how it is sold")).toBeTruthy();
    expect(screen.getByText("Active in storefront")).toBeTruthy();
    // Folded: what a shopper reads, and what only the store needs.
    const description = screen.getByRole("button", { name: /Description and details/ });
    const more = screen.getByRole("button", { name: /More settings/ });
    expect(description.getAttribute("aria-expanded")).toBe("false");
    expect(more.getAttribute("aria-expanded")).toBe("false");
    expect(screen.queryByText("cost field")).toBeNull();
    expect(screen.queryByText("google listing")).toBeNull();
    fireEvent.click(more);
    expect(screen.getByText("cost field")).toBeTruthy();
    expect(screen.getByText("off sale")).toBeTruthy();
    expect(screen.getByText("google listing")).toBeTruthy();
  });

  it("opens the fold that holds a field the save stopped on", () => {
    show({ cost: "The cost is not a number" });
    expect(
      screen.getByRole("button", { name: /More settings/ }).getAttribute("aria-expanded"),
    ).toBe("true");
    expect(screen.getByText("cost field")).toBeTruthy();
  });

  it("has no button that pretends to write a description", () => {
    show();
    fireEvent.click(screen.getByRole("button", { name: /Description and details/ }));
    expect(screen.queryByRole("button", { name: /AI copywriter|صياغة وصف ذكي/ })).toBeNull();
  });
});
