import { MutationCache, QueryClient, onlineManager } from "@tanstack/react-query";
import { act, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { immediateMutationDefaults, useBrowserOnline } from "../src/lib/browser-connectivity";
import { watchDeviceHealth } from "../src/lib/watch-device-health";
import { runAdminWorker } from "./helpers/admin-worker";
import { CheckoutReviewHint } from "../src/features/checkout/components/CheckoutReviewHint";

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
  onlineManager.setOnline(true);
});

describe("offline writes", () => {
  it("rejects an offline mutation without running or replaying the write", async () => {
    const online = vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    onlineManager.setOnline(false);
    const queryClient = new QueryClient({
      mutationCache: new MutationCache({ onMutate: immediateMutationDefaults.onMutate }),
      defaultOptions: { mutations: { networkMode: "always", retry: false } },
    });
    const write = vi.fn(async () => "saved");
    const mutation = queryClient.getMutationCache().build(queryClient, { mutationFn: write });
    await expect(mutation.execute(undefined)).rejects.toThrow("OFFLINE_WRITE");
    expect(mutation.state.isPaused).toBe(false);
    online.mockReturnValue(true);
    onlineManager.setOnline(true);
    await queryClient.resumePausedMutations();
    expect(write).not.toHaveBeenCalled();
    await expect(mutation.execute(undefined)).resolves.toBe("saved");
    expect(write).toHaveBeenCalledOnce();
    queryClient.clear();
  });

  it("keeps checkout unavailable offline and recovers without auto-submitting", () => {
    const online = vi.spyOn(navigator, "onLine", "get").mockReturnValue(true);
    const review = vi.fn(() => true);
    function Checkout() {
      const connected = useBrowserOnline();
      return (
        <CheckoutReviewHint
          offline={!connected}
          hint={null}
          noPayment={false}
          noFulfillment={false}
          review={review}
          t={(_ar, en) => en}
        />
      );
    }
    render(<Checkout />);
    expect(screen.getByRole("button", { name: "Review required details" })).toBeTruthy();
    act(() => {
      online.mockReturnValue(false);
      window.dispatchEvent(new Event("offline"));
    });
    expect(screen.getByRole("status")).toHaveTextContent("Reconnect to complete your order.");
    act(() => {
      online.mockReturnValue(true);
      window.dispatchEvent(new Event("online"));
    });
    expect(screen.getByRole("button", { name: "Review required details" })).toBeTruthy();
    expect(review).not.toHaveBeenCalled();
  });
});

describe("device recovery", () => {
  it("waits offline, coalesces simultaneous wakes, and cleans up after unmount", async () => {
    const online = vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    vi.spyOn(document, "visibilityState", "get").mockReturnValue("visible");
    let release!: () => void;
    const check = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          release = resolve;
        }),
    );
    const watcher = watchDeviceHealth(check);
    expect(check).not.toHaveBeenCalled();
    online.mockReturnValue(true);
    window.dispatchEvent(new Event("online"));
    window.dispatchEvent(new Event("focus"));
    window.dispatchEvent(new Event("focus"));
    expect(check).toHaveBeenCalledTimes(1);
    release();
    await waitFor(() => expect(check).toHaveBeenCalledTimes(2));
    watcher.stop();
    release();
    window.dispatchEvent(new Event("focus"));
    expect(check).toHaveBeenCalledTimes(2);
  });

  it("reads nothing again on a return while the last check is fresh, but always on a reconnect", async () => {
    vi.spyOn(navigator, "onLine", "get").mockReturnValue(true);
    vi.spyOn(document, "visibilityState", "get").mockReturnValue("visible");
    const now = vi.spyOn(Date, "now").mockReturnValue(1_000_000);
    const check = vi.fn(async () => undefined);
    const watcher = watchDeviceHealth(check, 60_000, 60_000);
    await waitFor(() => expect(check).toHaveBeenCalledTimes(1));
    await Promise.resolve();
    window.dispatchEvent(new Event("focus"));
    document.dispatchEvent(new Event("visibilitychange"));
    expect(check).toHaveBeenCalledTimes(1);
    window.dispatchEvent(new Event("online"));
    expect(check).toHaveBeenCalledTimes(2);
    await Promise.resolve();
    now.mockReturnValue(1_000_000 + 60_001);
    window.dispatchEvent(new Event("focus"));
    expect(check).toHaveBeenCalledTimes(3);
    watcher.stop();
  });
});

describe("admin worker network isolation", () => {
  const navigation = (path: string) => ({
    mode: "navigate",
    method: "GET",
    url: "https://boutq.store" + path,
  });
  it("does not intercept lookalike routes or writes, nor cache network responses", async () => {
    const onlineResponse = new Response("private admin");
    const fetcher = vi.fn(async () => onlineResponse);
    const worker = runAdminWorker({ fetch: fetcher });
    expect(await worker.fire("fetch", { request: navigation("/administrator") })).toBeUndefined();
    expect(
      await worker.fire("fetch", { request: { ...navigation("/admin"), method: "POST" } }),
    ).toBeUndefined();
    expect(fetcher).not.toHaveBeenCalled();
    expect(await worker.fire("fetch", { request: navigation("/admin/orders") })).toBe(
      onlineResponse,
    );
    expect(worker.stored.size).toBe(0);
  });

  it("falls back when the network and cache both fail, and preserves HTTP errors", async () => {
    const response = new Response("Unavailable", { status: 503 });
    const fetcher = vi.fn(async () => response);
    const worker = runAdminWorker({ fetch: fetcher });
    expect(await worker.fire("fetch", { request: navigation("/admin") })).toBe(response);
    fetcher.mockRejectedValue(new Error("offline"));
    vi.spyOn(worker.caches, "match").mockRejectedValue(new Error("cache unavailable"));
    const fallback = (await worker.fire("fetch", { request: navigation("/admin") })) as Response;
    expect(fallback.status).toBe(503);
    expect(await fallback.text()).toContain("Try again");
  });

  it("caches only the verified public offline page, not a redirect to a private page", async () => {
    const offline = new Response('<meta name="boutq-offline-shell" content="1">offline shell', {
      headers: { "content-type": "text/html" },
    });
    Object.defineProperty(offline, "url", { value: "https://boutq.store/admin-app/offline" });
    const fetcher = vi.fn(async () => offline);
    const worker = runAdminWorker({ fetch: fetcher });
    await worker.fire("install", {});
    expect(worker.stored.size).toBe(1);
    const privatePage = new Response("private admin", { headers: { "content-type": "text/html" } });
    Object.defineProperty(privatePage, "url", { value: "https://boutq.store/admin" });
    const rejected = runAdminWorker({ fetch: async () => privatePage });
    await rejected.fire("install", {});
    expect(rejected.stored.size).toBe(0);
  });
});
