import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

// Alerts on the installed admin, on screen: which devices can take them (an iPhone only from the
// app on its home screen), the account settings' card turning them on, testing and off for this
// device, and the kinds of alert it takes (src/lib/alert-choices.ts). The database's rule is tests/web-push-alerts-migration.test.ts; the
// encryption, tests/web-push-crypto.test.ts.

const state = vi.hoisted(() => ({
  device: {
    serviceWorker: true,
    pushManager: true,
    notification: true,
    ios: false,
    standalone: false,
  },
  subscribed: false,
  unavailable: false,
  on: vi.fn(async (_brand: string): Promise<"on" | "blocked"> => "on"),
  off: vi.fn(async () => undefined),
  test: vi.fn(
    async (
      _lang: string,
    ): Promise<{ outcome: string; status: number | null; reason: string | null }> => ({
      outcome: "sent",
      status: 201,
      reason: null,
    }),
  ),
  // What the platform knows of the device (`web_push_device_state`), once it has a subscription.
  platform: {
    choices: {},
    gone: false,
    lastSentAt: null,
    lastFailedAt: null,
    lastError: null,
  } as Record<string, unknown> | null,
  choices: {} as Record<string, unknown>,
  setChoice: vi.fn(async (kind: string, on: boolean) => ({ order_new: true, [kind]: on })),
  modules: { bookings: false } as Record<string, boolean>,
}));

const webPush = async (importOriginal: () => Promise<object>) => ({
  ...(await importOriginal()),
  thisDevice: () => state.device,
  currentAlertSubscription: async () => (state.subscribed ? { endpoint: "x" } : null),
  deviceAlertState: async () => {
    if (state.unavailable) throw new Error("Failed to fetch");
    return state.subscribed
      ? { endpoint: "https://web.push.apple.com/x", state: state.platform }
      : null;
  },
  turnOnOrderAlerts: async (brand: string) => {
    const result = await state.on(brand);
    if (result === "on") {
      state.subscribed = true;
      Object.defineProperty(window, "Notification", {
        value: { permission: "granted" },
        configurable: true,
      });
    }
    return result;
  },
  turnOffOrderAlerts: async () => {
    await state.off();
    state.subscribed = false;
  },
  sendDeviceTest: state.test,
  deviceAlertChoices: async () => state.choices,
  setDeviceAlertChoice: state.setChoice,
});
vi.mock("../src/lib/web-push", (io) => webPush(io));
vi.mock("@/lib/web-push", (io) => webPush(io));
vi.mock("../src/lib/data/push", () => ({}));
vi.mock("@/lib/data/push", () => ({}));
vi.mock("../src/lib/i18n", () => ({ useI18n: () => ({ lang: "en" }) }));
vi.mock("@/lib/i18n", () => ({ useI18n: () => ({ lang: "en" }) }));
vi.mock("../src/lib/brand-context", () => ({ useBrand: () => ({ id: "brand-1" }) }));
vi.mock("@/lib/brand-context", () => ({ useBrand: () => ({ id: "brand-1" }) }));
const storeProfile = () => ({
  useAdminStoreProfile: () => ({ profile: { modules: state.modules } }),
});
vi.mock("../src/hooks/use-store-profile", () => storeProfile());
vi.mock("@/hooks/use-store-profile", () => storeProfile());
const toasts = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), warning: vi.fn() }));
vi.mock("sonner", () => ({ toast: toasts }));

const { alertsAvailability } = await import("../src/lib/web-push");
const { OrderAlertsSettings } =
  await import("../src/features/settings/tabs/account/OrderAlertsSettings");

afterEach(() => {
  state.device = {
    serviceWorker: true,
    pushManager: true,
    notification: true,
    ios: false,
    standalone: false,
  };
  state.subscribed = false;
  state.unavailable = false;
  state.platform = {
    choices: {},
    gone: false,
    lastSentAt: null,
    lastFailedAt: null,
    lastError: null,
  };
  state.choices = {};
  state.modules = { bookings: false };
  vi.clearAllMocks();
});

describe("which devices can take order alerts", () => {
  const device = {
    serviceWorker: true,
    pushManager: true,
    notification: true,
    ios: false,
    standalone: false,
  };
  it("an iPhone only from the app on its home screen", () => {
    expect(alertsAvailability({ ...device, ios: true, pushManager: false })).toBe("needs-install");
    expect(alertsAvailability({ ...device, ios: true, standalone: true })).toBe("supported");
  });
  it("any browser with service workers, push and notifications", () => {
    expect(alertsAvailability(device)).toBe("supported");
    expect(alertsAvailability({ ...device, pushManager: false })).toBe("unsupported");
    expect(alertsAvailability({ ...device, serviceWorker: false })).toBe("unsupported");
  });
});

describe("the order alerts card", () => {
  it("turns alerts on for the store being looked at, then offers a test and a way off", async () => {
    Object.defineProperty(window, "Notification", {
      value: { permission: "default" },
      configurable: true,
    });
    render(<OrderAlertsSettings />);
    fireEvent.click(await screen.findByRole("button", { name: "Turn on alerts" }));
    await waitFor(() => expect(state.on).toHaveBeenCalledWith("brand-1"));
    fireEvent.click(await screen.findByRole("button", { name: "Send a test" }));
    await waitFor(() => expect(state.test).toHaveBeenCalledWith("en"));
    await waitFor(() =>
      expect(toasts.success).toHaveBeenCalledWith(
        "Sent through Apple. Check this device for the notification.",
        expect.objectContaining({
          description: expect.stringContaining("notifications for Boutq"),
        }),
      ),
    );
    await waitFor(() =>
      expect((screen.getByRole("button", { name: "Turn off" }) as HTMLButtonElement).disabled).toBe(
        false,
      ),
    );
    fireEvent.click(screen.getByRole("button", { name: "Turn off" }));
    await waitFor(() => expect(state.off).toHaveBeenCalled());
    expect(await screen.findByRole("button", { name: "Turn on alerts" })).toBeTruthy();
  });

  it("tells an iPhone in Safari how to add the app first, and offers no button", async () => {
    state.device = { ...state.device, ios: true, pushManager: false };
    render(<OrderAlertsSettings />);
    expect(await screen.findByText(/Add to Home Screen/)).toBeTruthy();
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("says where to unblock when the person said no", async () => {
    Object.defineProperty(window, "Notification", {
      value: { permission: "denied" },
      configurable: true,
    });
    render(<OrderAlertsSettings />);
    expect(await screen.findByText(/blocked for Boutq/)).toBeTruthy();
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("shows a device already subscribed as on", async () => {
    Object.defineProperty(window, "Notification", {
      value: { permission: "granted" },
      configurable: true,
    });
    state.subscribed = true;
    render(<OrderAlertsSettings />);
    expect(await screen.findByRole("button", { name: "Send a test" })).toBeTruthy();
  });
});

describe("what the card says of this device's alerts", () => {
  const subscribedDevice = () => {
    Object.defineProperty(window, "Notification", {
      value: { permission: "granted" },
      configurable: true,
    });
    state.subscribed = true;
  };

  it("never reads On for a device whose push service dropped it, and offers to turn them on again", async () => {
    subscribedDevice();
    state.platform = { ...state.platform, gone: true };
    render(<OrderAlertsSettings />);
    expect(await screen.findByText(/Alerts stopped on this device/)).toBeTruthy();
    expect(screen.queryByText("On")).toBeNull();
    state.platform = { ...state.platform, gone: false };
    fireEvent.click(screen.getByRole("button", { name: "Turn on again" }));
    await waitFor(() => expect(state.on).toHaveBeenCalledWith("brand-1"));
    expect(await screen.findByRole("button", { name: "Send a test" })).toBeTruthy();
  });

  it("does not claim alerts are on when the platform is unreachable, and recovers on focus", async () => {
    subscribedDevice();
    state.unavailable = true;
    render(<OrderAlertsSettings />);
    expect(await screen.findByText(/Could not verify alert status/)).toBeTruthy();
    expect(screen.queryByText("On")).toBeNull();
    state.unavailable = false;
    fireEvent.focus(window);
    expect(await screen.findByRole("button", { name: "Send a test" })).toBeTruthy();
    Object.defineProperty(window, "Notification", {
      value: { permission: "denied" },
      configurable: true,
    });
    fireEvent.focus(window);
    expect(await screen.findByText(/blocked for Boutq/)).toBeTruthy();
    expect(screen.queryByText("On")).toBeNull();
  });

  it("treats a device the platform does not have as stopped", async () => {
    subscribedDevice();
    state.platform = null;
    render(<OrderAlertsSettings />);
    expect(await screen.findByRole("button", { name: "Turn on again" })).toBeTruthy();
  });

  it("says when the last alert went, and through whom", async () => {
    subscribedDevice();
    state.platform = { ...state.platform, lastSentAt: "2026-12-04T10:30:00Z" };
    render(<OrderAlertsSettings />);
    expect(await screen.findByText(/^Last alert sent through Apple: 4 Dec/)).toBeTruthy();
  });

  it("says the last alert did not go through, and why", async () => {
    subscribedDevice();
    state.platform = {
      ...state.platform,
      lastSentAt: "2026-12-03T10:30:00Z",
      lastFailedAt: "2026-12-04T10:30:00Z",
      lastError: "403 BadJwtToken",
    };
    render(<OrderAlertsSettings />);
    expect(
      await screen.findByText(/The last alert did not go through .*403 BadJwtToken/),
    ).toBeTruthy();
  });

  it("says what the push service answered a test it refused", async () => {
    subscribedDevice();
    state.test.mockResolvedValueOnce({ outcome: "failed", status: 403, reason: "403 BadJwtToken" });
    render(<OrderAlertsSettings />);
    fireEvent.click(await screen.findByRole("button", { name: "Send a test" }));
    await waitFor(() =>
      expect(toasts.error).toHaveBeenCalledWith("The alert did not go through: 403 BadJwtToken"),
    );
  });

  it("turns to stopped when a test finds the push service dropped the device", async () => {
    subscribedDevice();
    state.test.mockResolvedValueOnce({ outcome: "gone", status: 410, reason: "410 Unregistered" });
    render(<OrderAlertsSettings />);
    fireEvent.click(await screen.findByRole("button", { name: "Send a test" }));
    // The test marked it gone on the platform.
    state.platform = { ...state.platform, gone: true };
    expect(await screen.findByRole("button", { name: "Turn on again" })).toBeTruthy();
  });
});

describe("the kinds of alert a device takes", () => {
  const subscribedDevice = () => {
    Object.defineProperty(window, "Notification", {
      value: { permission: "granted" },
      configurable: true,
    });
    state.subscribed = true;
  };

  it("starts with new orders on and the rest off, and saves a change on its switch", async () => {
    subscribedDevice();
    render(<OrderAlertsSettings />);
    const newOrder = await screen.findByRole("switch", { name: "New order from the store" });
    expect(newOrder.getAttribute("aria-checked")).toBe("true");
    const staff = screen.getByRole("switch", { name: "Order added by staff" });
    expect(staff.getAttribute("aria-checked")).toBe("false");
    expect(screen.getByRole("switch", { name: "Low stock" }).getAttribute("aria-checked")).toBe(
      "false",
    );
    fireEvent.click(staff);
    await waitFor(() => expect(state.setChoice).toHaveBeenCalledWith("order_new_staff", true));
    await waitFor(() => expect(staff.getAttribute("aria-checked")).toBe("true"));
  });

  it("shows what the device saved, and offers booking requests only to a store that books", async () => {
    subscribedDevice();
    state.choices = { order_new: false, low_stock: true };
    render(<OrderAlertsSettings />);
    expect(
      (await screen.findByRole("switch", { name: "New order from the store" })).getAttribute(
        "aria-checked",
      ),
    ).toBe("false");
    expect(screen.getByRole("switch", { name: "Low stock" }).getAttribute("aria-checked")).toBe(
      "true",
    );
    expect(screen.queryByRole("switch", { name: "New booking request" })).toBeNull();
  });

  it("offers booking requests, on, where the store takes bookings", async () => {
    subscribedDevice();
    state.modules = { bookings: true };
    render(<OrderAlertsSettings />);
    const booking = await screen.findByRole("switch", { name: "New booking request" });
    expect(booking.getAttribute("aria-checked")).toBe("true");
  });

  it("shows no choices before alerts are on", async () => {
    Object.defineProperty(window, "Notification", {
      value: { permission: "default" },
      configurable: true,
    });
    render(<OrderAlertsSettings />);
    await screen.findByRole("button", { name: "Turn on alerts" });
    expect(screen.queryByRole("switch")).toBeNull();
  });
});
