import React from "react";
import { act, fireEvent, render, renderHook, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

// "Fix checkout first" (2026-12-25). Pressing "Place order" with an empty form showed one short
// note at the foot of the page and moved nothing, the fields three screens up; a dialog about an
// account opened after the first field; a guest typed eight fields again for every order; and a
// number field left empty wrote "0" in the address, which then passed as one.

const brand = { id: "b1", slug: "pura" };
const storefront = {
  useIsServicesStore: () => false,
  useStorefront: () => ({ brand }),
  formatPrice: (amount: number) => `${amount.toFixed(3)} BHD`,
  pickName: (_lang: string, item: { name: string }) => item.name,
};
vi.mock("../src/lib/storefront-context", () => storefront);
vi.mock("@/lib/storefront-context", () => storefront);
vi.mock("@tanstack/react-router", () => ({
  Link: ({ children, params }: { children: React.ReactNode; params: { slug: string } }) => (
    <a href={`/${params.slug}/auth`}>{children}</a>
  ),
}));
const session = { getCurrentSession: vi.fn(async (): Promise<unknown> => null) };
vi.mock("../src/lib/auth/session", () => session);
vi.mock("@/lib/auth/session", () => session);
const data = { isRegisteredCustomer: vi.fn(async () => true) };
vi.mock("../src/lib/data/checkout", () => data);
vi.mock("@/lib/data/checkout", () => data);

const { checkoutFieldProblems, checkoutFormProblem } =
  await import("../src/features/checkout/lib/checkout-validation");
const { marksNow } = await import("../src/features/checkout/lib/field-problems");
const { useFieldMarks } = await import("../src/features/checkout/hooks/use-field-marks");
const { useRememberedDetails } =
  await import("../src/features/checkout/hooks/use-remembered-details");
const { useRegisteredAccountCheck } =
  await import("../src/features/checkout/hooks/use-registered-account-check");
const { readRemembered, writeRemembered, withRemembered } =
  await import("../src/features/checkout/lib/remembered-details");
const { CustomerDetailsCard } =
  await import("../src/features/checkout/components/CustomerDetailsCard");
const { DeliveryAddressCard } =
  await import("../src/features/checkout/components/DeliveryAddressCard");
const { DestinationChoice } = await import("../src/features/checkout/components/DestinationChoice");
const { OrderExtrasCard } = await import("../src/features/checkout/components/OrderExtrasCard");
const { MobileCartPeek } = await import("../src/features/checkout/components/MobileCartPeek");
const { Input } = await import("../src/components/ui/input");
const { holdsAnAmount, installNumericInputBehavior } =
  await import("../src/lib/numeric-input-behavior");

type Form = React.ComponentProps<typeof CustomerDetailsCard>["form"];
type AddressProps = React.ComponentProps<typeof DeliveryAddressCard>;
type FormInput = Parameters<typeof checkoutFieldProblems>[0];

const t = (_ar: string, en: string) => en;
const blank: Form = {
  name: "",
  phone: "",
  email: "",
  label: "",
  region: "",
  block: "",
  road: "",
  house: "",
  flat: "",
  notes: "",
};
const full: Form = {
  ...blank,
  name: "Sara",
  phone: "+97333334444",
  region: "sadad",
  block: "1034",
  road: "12",
  house: "7",
};
const input = (form: Form, over: Partial<FormInput> = {}): FormInput => ({
  form,
  fulfillment: "delivery",
  acceptedTerms: true,
  selectedCountryCode: "BH",
  method: "cod",
  benefitReceipt: null,
  branches: [],
  branchId: "",
  digitalChannel: "email",
  digitalContact: "",
  t,
  ...over,
});
const fields = (value: FormInput) => checkoutFieldProblems(value).map((p) => p.field);

/** Checkout's two cards over one form, as the page wires them. */
function Checkout({ start = blank }: { start?: Form }) {
  const [form, setForm] = React.useState(start);
  const { marks, showProblems } = useFieldMarks(input(form), null);
  const address: AddressProps = {
    currency: "BHD",
    form,
    handleAddressChange: () => undefined,
    home: "BH",
    homeEstimateLines: [],
    lang: "en",
    savedAddresses: [],
    selectedAddressId: "manual",
    selectedCountryCode: "BH",
    selectedDestination: "BH",
    selectedZone: undefined,
    setForm,
    setSelectedAddressId: () => undefined,
    setSelectedCountryCode: () => undefined,
    setSelectedDestination: () => undefined,
    settings: { delivery_fee: 2 } as AddressProps["settings"],
    t,
    totalCartQuantity: 1,
    zones: [],
    marks,
  };
  return (
    <>
      <CustomerDetailsCard
        checkRegisteredAccount={async () => undefined}
        home="BH"
        form={form}
        fulfillment="delivery"
        marks={marks}
        setForm={setForm}
        setWhatsappOrderUpdates={() => undefined}
        t={t}
        whatsappOrderUpdates={false}
        whatsappUpdatesReady={false}
      />
      <DeliveryAddressCard {...address} />
      <button type="button" onClick={() => showProblems()}>
        Place order
      </button>
    </>
  );
}

beforeEach(() => {
  localStorage.clear();
  session.getCurrentSession.mockResolvedValue(null);
  data.isRegisteredCustomer.mockResolvedValue(true);
});

describe("everything missing is found at once", () => {
  it("names each field, and the order as a whole in the words it had", () => {
    expect(fields(input(blank))).toEqual(["phone", "name", "region", "block", "road", "house"]);
    expect(checkoutFormProblem(input(blank))).toEqual({
      code: "name_phone",
      message: "Name and phone are required",
    });
    expect(fields(input(full))).toEqual([]);
    expect(fields(input({ ...full, road: " " }))).toEqual(["road"]);
  });

  it("asks an address abroad for no block, and a pickup for no address", () => {
    expect(fields(input({ ...full, block: "" }, { selectedCountryCode: "SA" }))).toEqual([]);
    expect(fields(input(blank, { fulfillment: "pickup", branches: [{}] }))).toEqual([
      "phone",
      "name",
      "branch",
    ]);
  });
});

describe("Place order with something missing", () => {
  it("marks each field and goes to the first", () => {
    render(<Checkout />);
    fireEvent.click(screen.getByRole("button", { name: "Place order" }));
    const phone = document.getElementById("checkout-phone") as HTMLInputElement;
    expect(document.activeElement).toBe(phone);
    expect(phone).toHaveAccessibleDescription("Phone number is required");
    for (const [id, words] of [
      ["checkout-name", "Name is required"],
      ["checkout-region", "Area is required"],
      ["checkout-block", "Block is required"],
      ["checkout-road", "Road is required"],
      ["checkout-house", "House is required"],
    ]) {
      const field = document.getElementById(id);
      expect(field).toHaveAttribute("aria-invalid", "true");
      expect(field).toHaveAccessibleDescription(words);
    }
    expect(document.getElementById("checkout-flat")).not.toHaveAttribute("aria-invalid");
  });

  it("goes past what is filled in, and a mark leaves as its field is", () => {
    render(<Checkout start={{ ...full, block: "", house: "" }} />);
    fireEvent.click(screen.getByRole("button", { name: "Place order" }));
    const block = document.getElementById("checkout-block") as HTMLInputElement;
    expect(document.activeElement).toBe(block);
    fireEvent.change(block, { target: { value: "428" } });
    expect(screen.queryByText("Block is required")).toBeNull();
    expect(screen.getByText("House is required")).toBeInTheDocument();
  });

  it("does not call a phone too short while it is being typed", () => {
    const short = { ...full, phone: "+973333" };
    const pressed = { problems: checkoutFieldProblems(input(short)), form: short };
    expect(marksNow(pressed, pressed).phone).toBeTruthy();
    const typing = { ...full, phone: "+9733333" };
    expect(
      marksNow(pressed, { problems: checkoutFieldProblems(input(typing)), form: typing }),
    ).toEqual({});
  });
});

describe("a number field that is a code", () => {
  it("is an amount only when nothing says it is a code", () => {
    expect(holdsAnAmount({ inputMode: "decimal" })).toBe(true);
    expect(holdsAnAmount({ type: "number" })).toBe(true);
    expect(holdsAnAmount({ inputMode: "numeric", autoComplete: "one-time-code" })).toBe(false);
    expect(holdsAnAmount({ inputMode: "numeric", autoComplete: "postal-code" })).toBe(false);
    expect(holdsAnAmount({ inputMode: "numeric", optedOut: true })).toBe(false);
  });

  it("leaves an address field that was only touched empty, with the page's own rule on", () => {
    installNumericInputBehavior();
    render(<Checkout />);
    for (const id of ["checkout-block", "checkout-road", "checkout-house", "checkout-flat"]) {
      const field = document.getElementById(id) as HTMLInputElement;
      act(() => field.focus());
      act(() => field.blur());
      expect(field.value, id).toBe("");
      fireEvent.change(field, { target: { value: "12" } });
      act(() => field.focus());
      fireEvent.change(field, { target: { value: "" } });
      act(() => field.blur());
      expect(field.value, id).toBe("");
    }
  });

  it("keeps an amount left empty empty, and gives back a zero it cleared", () => {
    installNumericInputBehavior();
    function Amount({ start }: { start: string }) {
      const [value, setValue] = React.useState(start);
      return (
        <Input
          aria-label={`from ${start || "empty"}`}
          inputMode="decimal"
          value={value}
          onChange={(e) => setValue(e.target.value)}
        />
      );
    }
    render(
      <>
        <Amount start="" />
        <Amount start="0.000" />
        <Amount start="5" />
      </>,
    );
    const visit = (name: string, typed?: string) => {
      const field = screen.getByLabelText(name) as HTMLInputElement;
      act(() => field.focus());
      const opened = field.value;
      if (typed !== undefined) fireEvent.change(field, { target: { value: typed } });
      act(() => field.blur());
      return [opened, field.value];
    };
    expect(visit("from empty")).toEqual(["", ""]);
    expect(visit("from 0.000")).toEqual(["", "0.000"]);
    expect(visit("from 5", "")).toEqual(["5", "0"]);
  });
});

describe("an account with the phone typed", () => {
  it("is said in a line under the phone, for that number only", async () => {
    const { result } = renderHook(() => useRegisteredAccountCheck({ brand, session: null }));
    await act(() => result.current.checkRegisteredAccount("phone", full.phone));
    expect(result.current.account).toEqual({ field: "phone", value: full.phone });
    const card = (form: Form) => (
      <CustomerDetailsCard
        account={result.current.account}
        checkRegisteredAccount={async () => undefined}
        home="BH"
        form={form}
        fulfillment="delivery"
        setForm={() => undefined}
        setWhatsappOrderUpdates={() => undefined}
        t={t}
        whatsappOrderUpdates={false}
        whatsappUpdatesReady={false}
      />
    );
    const { rerender } = render(card(full));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.getByRole("status")).toHaveTextContent("This number has an account here.");
    expect(screen.getByRole("link")).toHaveAttribute("href", "/pura/auth");
    rerender(card({ ...full, phone: "+97333334445" }));
    expect(screen.queryByRole("status")).toBeNull();
  });
});

describe("details kept on a guest's device", () => {
  function useDevice(start: Form, signedIn: boolean) {
    const [form, setForm] = React.useState(start);
    const kept = useRememberedDetails({
      slug: "pura",
      form,
      setForm,
      country: "BH",
      signedIn,
      enabled: true,
    });
    return { form, setForm, ...kept };
  }
  const open = (start: Form, signedIn = false) => renderHook(() => useDevice(start, signedIn));

  it("are kept only once asked for, and gone as soon as they are not", () => {
    const { result } = open(full);
    expect(readRemembered("pura", Date.now())).toBeNull();
    act(() => result.current.chooseRemember(true));
    expect(readRemembered("pura", Date.now())).toMatchObject({
      name: "Sara",
      address: { country: "BH", block: "1034" },
    });
    // Another store on the same device never reads them.
    expect(readRemembered("zh", Date.now())).toBeNull();
    act(() => result.current.chooseRemember(false));
    expect(readRemembered("pura", Date.now())).toBeNull();
  });

  it("fill an empty form next time, and clear from it", async () => {
    const last = open(full);
    act(() => last.result.current.chooseRemember(true));
    const { result } = open(blank);
    await waitFor(() => expect(result.current.filled).toBe(true));
    expect(result.current.form).toMatchObject({ name: "Sara", block: "1034", notes: "" });
    act(() => result.current.forget());
    expect(result.current.form).toEqual(blank);
    expect(readRemembered("pura", Date.now())).toBeNull();
  });

  it("never fill what the shopper typed, nor a signed-in shopper's form", async () => {
    const last = open(full);
    act(() => last.result.current.chooseRemember(true));
    const typed = open({ ...blank, name: "Noor" });
    session.getCurrentSession.mockResolvedValue({ user: { id: "u1" } });
    const member = open(blank, true);
    await act(async () => undefined);
    expect(typed.result.current.form.name).toBe("Noor");
    expect(typed.result.current.form.phone).toBe("");
    expect(member.result.current.form).toEqual(blank);
  });

  it("leave an address in another country out, and are forgotten after a year", () => {
    const details = {
      name: "Sara",
      phone: "+97333334444",
      email: "",
      address: { country: "SA", region: "Riyadh", block: "", road: "x", house: "y", flat: "" },
    };
    expect(withRemembered(blank, details, "BH")).toMatchObject({ name: "Sara", region: "" });
    writeRemembered("pura", details, 0);
    expect(readRemembered("pura", 366 * 86_400_000)).toBeNull();
    expect(localStorage.length).toBe(0);
    localStorage.setItem("checkout-details:pura", "{not json");
    expect(readRemembered("pura", 0)).toBeNull();
  });
});

describe("where the order goes", () => {
  it("is one row a place, with its time and its fee, and says which is chosen", () => {
    const choose = vi.fn();
    const zone = {
      id: "z1",
      name_ar: "السعودية",
      name_en: "Saudi Arabia",
      countries: ["SA"],
      fee: 5,
      pricing_type: "per_piece",
      estimate_ar: "7 أيام",
      estimate_en: "7 days",
    };
    render(
      <DestinationChoice
        currency="BHD"
        home="BH"
        homeEstimateLines={[]}
        lang="en"
        pieces={2}
        selected="BH"
        onSelect={choose}
        settings={{ delivery_fee: 2 } as AddressProps["settings"]}
        t={t}
        zones={[zone] as unknown as AddressProps["zones"]}
      />,
    );
    expect(screen.getByRole("button", { name: /Bahrain/ })).toHaveAttribute("aria-pressed", "true");
    const saudi = screen.getByRole("button", { name: /Saudi Arabia/ });
    expect(saudi).toHaveTextContent("10.000 BHD");
    expect(saudi).toHaveTextContent("5.000 BHD per piece");
    expect(saudi).toHaveTextContent("7 days");
    fireEvent.click(saudi);
    expect(choose).toHaveBeenCalledWith("z1");
  });
});

describe("the page around the fields", () => {
  it("keeps the email box while its first letter is typed", () => {
    function Extras() {
      const [form, setForm] = React.useState(blank);
      return (
        <OrderExtrasCard
          checkRegisteredAccount={async () => undefined}
          form={form}
          setForm={setForm}
          signedIn={false}
          save={false}
          onSave={() => undefined}
          t={t}
        />
      );
    }
    render(<Extras />);
    fireEvent.click(screen.getByRole("button", { name: /Add an email/ }));
    const email = screen.getByLabelText("Email (optional)");
    fireEvent.change(email, { target: { value: "s" } });
    expect(screen.getByLabelText("Email (optional)")).toBe(email);
    expect(document.activeElement).toBe(email);
    expect(
      screen.getByRole("checkbox", { name: /Save my details on this device/ }),
    ).not.toBeChecked();
  });

  it("says the delivery fee is in the total at the top", () => {
    const cart = [
      { cart_line_id: "a", name: "Najm", qty: 1, price: 23.1, image: null },
    ] as unknown as React.ComponentProps<typeof MobileCartPeek>["cart"];
    const peek = (delivery: number | null) => (
      <MobileCartPeek
        cart={cart}
        grandTotal={25.1}
        currency="BHD"
        lang="en"
        delivery={delivery}
        t={t}
      />
    );
    const { rerender } = render(peek(2));
    expect(screen.getByRole("button")).toHaveTextContent("Includes 2.000 BHD delivery");
    rerender(peek(0));
    expect(screen.getByRole("button")).toHaveTextContent("Free delivery");
    rerender(peek(null));
    expect(screen.getByRole("button")).not.toHaveTextContent(/delivery/i);
  });
});
