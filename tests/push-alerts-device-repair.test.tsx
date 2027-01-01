import React from "react";
import { render, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// A device's alerts repaired when the admin opens (src/lib/web-push.ts, the owner's request of
// 2026-12-04): a subscription its push service dropped is given up for a new one with the same
// choices; when the browser will not take a new one without a tap, the admin asks for the tap
// (`AdminAppDevice`) instead of leaving the alerts stopped in silence.

const OLD = "https://web.push.apple.com/old";
const NEW = "https://web.push.apple.com/new";

const platform = vi.hoisted(() => ({
  state: vi.fn(),
  choices: vi.fn(),
  register: vi.fn(async () => undefined),
  save: vi.fn(async () => ({})),
  remove: vi.fn(async () => undefined),
}));
const data = () => ({
  fetchAlertDeviceState: platform.state,
  fetchAlertChoices: platform.choices,
  registerWebPushSubscription: platform.register,
  saveAlertChoices: platform.save,
  removeWebPushSubscription: platform.remove,
  sendAlertTest: vi.fn(),
});
vi.mock("../src/lib/data/push", () => data());
vi.mock("@/lib/data/push", () => data());
const session = () => ({ getCurrentUser: async () => ({ id: "u1" }) });
vi.mock("../src/lib/auth/session", () => session());
vi.mock("@/lib/auth/session", () => session());

const { syncAlertDevice, turnOnOrderAlerts, turnOffOrderAlerts } =
  await import("../src/lib/web-push");
const { rememberAlertDevice, rememberedAlertDevice } = await import("../src/lib/alert-device");

const subscription = (endpoint: string) => ({
  endpoint,
  unsubscribe: vi.fn(async () => {
    browser.current = null;
    return true;
  }),
  toJSON: () => ({ endpoint, keys: { p256dh: "B".repeat(87), auth: "a".repeat(22) } }),
});
const browser = {
  current: null as ReturnType<typeof subscription> | null,
  subscribe: vi.fn(async (): Promise<ReturnType<typeof subscription>> => subscription(NEW)),
};

beforeEach(() => {
  const registration = {
    scope: "https://boutq.store/admin",
    active: { state: "activated" },
    pushManager: {
      getSubscription: async () => browser.current,
      subscribe: browser.subscribe,
    },
  };
  Object.defineProperty(navigator, "serviceWorker", {
    value: {
      getRegistrations: async () => [registration],
      register: async () => registration,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    },
    configurable: true,
  });
  Object.defineProperty(window, "Notification", {
    value: { permission: "granted", requestPermission: async () => "granted" },
    configurable: true,
  });
  rememberAlertDevice({ brandId: "b1", endpoint: OLD, userId: "u1" });
  browser.current = subscription(OLD);
});
afterEach(() => {
  vi.clearAllMocks();
  window.localStorage.clear();
});

describe("a device's alerts when the admin opens", () => {
  it("takes a new subscription for one its push service dropped, keeping its choices", async () => {
    const old = browser.current!;
    platform.state.mockImplementation(async (endpoint: string) =>
      endpoint === OLD ? { gone: true, choices: { order_new: true } } : null,
    );
    platform.choices.mockResolvedValue({ order_new: true, low_stock: true, junk: "x" });
    expect(await syncAlertDevice()).toEqual({ kind: "repaired" });
    expect(old.unsubscribe).toHaveBeenCalled();
    expect(platform.register).toHaveBeenCalledWith(
      expect.objectContaining({ brandId: "b1", endpoint: NEW }),
    );
    expect(platform.save).toHaveBeenCalledWith(NEW, { order_new: true, low_stock: true });
    expect(platform.remove).toHaveBeenCalledWith(OLD);
    expect(rememberedAlertDevice()).toEqual({ brandId: "b1", endpoint: NEW, userId: "u1" });
  });

  it("asks for a tap when the browser will not take a new subscription by itself", async () => {
    platform.state.mockResolvedValue({ gone: true, choices: {} });
    browser.subscribe.mockRejectedValueOnce(new DOMException("needs a gesture", "NotAllowedError"));
    expect(await syncAlertDevice()).toEqual({ kind: "needs-tap", brandId: "b1" });
  });

  it("reports revoked notification permission without registering or subscribing", async () => {
    Object.defineProperty(window, "Notification", {
      value: { permission: "denied" },
      configurable: true,
    });
    expect(await syncAlertDevice()).toEqual({ kind: "permission-blocked" });
    expect(platform.register).not.toHaveBeenCalled();
    expect(browser.subscribe).not.toHaveBeenCalled();
  });

  it("does not silently recreate an explicitly disabled missing subscription", async () => {
    browser.current = null;
    await turnOffOrderAlerts();
    expect(platform.remove).toHaveBeenCalledWith(OLD);
    expect(rememberedAlertDevice()).toBeNull();
    expect(await syncAlertDevice()).toEqual({ kind: "none" });
    expect(browser.subscribe).not.toHaveBeenCalled();
  });

  it("changes nothing while the platform cannot be asked", async () => {
    platform.state.mockRejectedValue(new Error("Failed to fetch"));
    expect(await syncAlertDevice()).toEqual({ kind: "none" });
    expect(browser.current?.unsubscribe).not.toHaveBeenCalled();
    expect(platform.register).not.toHaveBeenCalled();
  });

  it("does nothing for a device whose alerts are as the store knows them", async () => {
    platform.state.mockResolvedValue({ gone: false, choices: {} });
    expect(await syncAlertDevice()).toEqual({ kind: "none" });
    expect(platform.register).not.toHaveBeenCalled();
  });
});

describe("turning alerts on", () => {
  it("never gives the store again a subscription its push service dropped", async () => {
    const old = browser.current!;
    platform.state.mockImplementation(async (endpoint: string) =>
      endpoint === OLD ? { gone: true, choices: {} } : null,
    );
    platform.choices.mockResolvedValue({ order_new: false });
    expect(await turnOnOrderAlerts("b1")).toBe("on");
    expect(old.unsubscribe).toHaveBeenCalled();
    expect(platform.register).toHaveBeenCalledWith(expect.objectContaining({ endpoint: NEW }));
    expect(platform.save).toHaveBeenCalledWith(NEW, { order_new: false });
    expect(platform.remove).toHaveBeenCalledWith(OLD);
  });

  it("keeps a subscription that still works", async () => {
    platform.state.mockResolvedValue({ gone: false, choices: {} });
    expect(await turnOnOrderAlerts("b1")).toBe("on");
    expect(browser.subscribe).not.toHaveBeenCalled();
    expect(platform.register).toHaveBeenCalledWith(expect.objectContaining({ endpoint: OLD }));
    expect(platform.remove).not.toHaveBeenCalled();
  });
});

describe("the admin when a device's alerts need a tap", () => {
  it("says so with a button that turns them on again", async () => {
    vi.resetModules();
    const toast = { warning: vi.fn(), success: vi.fn(), error: vi.fn() };
    const turnOn = vi.fn(async () => "on" as const);
    const mocks: Record<string, () => unknown> = {
      sonner: () => ({ toast }),
      "lib/web-push": () => ({
        ensureAdminWorker: async () => undefined,
        syncAlertDevice: async () => ({ kind: "needs-tap", brandId: "b1" }),
        turnOnOrderAlerts: turnOn,
      }),
      "lib/install-prompt": () => ({ captureInstallPrompt: () => undefined }),
      "lib/app-badge": () => ({ appBadgeFor: () => 0, showAppBadge: () => undefined }),
      "lib/new-arrivals": () => ({ useNewArrivals: () => [] }),
      "lib/i18n": () => ({ useI18n: () => ({ lang: "en" }) }),
      "@tanstack/react-router": () => ({ useRouterState: () => false }),
    };
    for (const [name, factory] of Object.entries(mocks)) {
      if (name.startsWith("lib/")) {
        vi.doMock(`@/${name}`, factory);
        vi.doMock(`../src/${name}`, factory);
      } else vi.doMock(name, factory);
    }
    const { AdminAppDevice } = await import("../src/features/admin-app/AdminAppDevice");
    render(<AdminAppDevice />);
    await waitFor(() => expect(toast.warning).toHaveBeenCalled());
    const [words, options] = toast.warning.mock.calls[0] as [
      string,
      { action: { label: string; onClick: () => void } },
    ];
    expect(words).toBe("Order alerts stopped here");
    expect(options.action.label).toBe("Turn on");
    options.action.onClick();
    await waitFor(() => expect(turnOn).toHaveBeenCalledWith("b1"));
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Alerts are back on"));
    // The same finding is not said again each time the connection or the page comes back.
    window.dispatchEvent(new Event("online"));
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(toast.warning).toHaveBeenCalledTimes(1);
  });
});
