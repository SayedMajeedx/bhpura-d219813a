import { QueryClient } from "@tanstack/react-query";
import { afterEach, describe, expect, it, vi } from "vitest";
import { waitForAdminWorker } from "../src/lib/admin-worker-activation";
import { releaseResponse, watchAppRelease } from "../src/lib/app-release";
import { reloadForNewBuild } from "../src/lib/stale-chunk";

const auth = vi.hoisted(() => ({ verifiedUser: vi.fn() }));
vi.mock("@/lib/auth/session", () => auth);
vi.mock("../src/lib/auth/session", () => auth);
import { ensureSessionUser } from "../src/lib/auth/ensure-session-user";

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  auth.verifiedUser.mockReset();
});

describe("release detection", () => {
  it("answers with only the build identity and does not cache it", async () => {
    const result = releaseResponse("GET", "build-2");
    expect(result.headers.get("cache-control")).toBe("no-store");
    expect(await result.json()).toEqual({ build: "build-2" });
    expect(releaseResponse("POST", "build-2").status).toBe(405);
  });

  it("announces a new build once, checks again on resume, and removes listeners", async () => {
    vi.useFakeTimers();
    const fetcher = vi.fn(async () => Response.json({ build: "build-2" }));
    vi.stubGlobal("fetch", fetcher);
    vi.spyOn(document, "visibilityState", "get").mockReturnValue("visible");
    vi.spyOn(navigator, "onLine", "get").mockReturnValue(true);
    const onUpdate = vi.fn();
    const stop = watchAppRelease(onUpdate, "build-1");
    await vi.advanceTimersByTimeAsync(1);
    expect(onUpdate).toHaveBeenCalledOnce();
    expect(fetcher).toHaveBeenCalledWith(
      "/api/health/release",
      expect.objectContaining({ cache: "no-store", credentials: "omit" }),
    );
    await vi.advanceTimersByTimeAsync(61_000);
    window.dispatchEvent(new Event("focus"));
    await vi.advanceTimersByTimeAsync(1);
    expect(fetcher).toHaveBeenCalledTimes(2);
    expect(onUpdate).toHaveBeenCalledOnce();
    stop();
    await vi.advanceTimersByTimeAsync(600_000);
    window.dispatchEvent(new Event("focus"));
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  it("rechecks immediately on reconnection even after a recent failed probe", async () => {
    vi.useFakeTimers();
    vi.spyOn(document, "visibilityState", "get").mockReturnValue("visible");
    vi.spyOn(navigator, "onLine", "get").mockReturnValue(true);
    const fetcher = vi.fn(async () => Response.json({ build: "next" }));
    fetcher.mockRejectedValueOnce(new Error("offline"));
    vi.stubGlobal("fetch", fetcher);
    const onUpdate = vi.fn();
    const stop = watchAppRelease(onUpdate, "current");
    await vi.advanceTimersByTimeAsync(1);
    window.dispatchEvent(new Event("online"));
    await vi.advanceTimersByTimeAsync(1);
    expect(fetcher).toHaveBeenCalledTimes(2);
    expect(onUpdate).toHaveBeenCalledWith("next");
    stop();
  });

  it("does not treat offline, a failed response or the current build as an update", async () => {
    vi.useFakeTimers();
    const online = vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    vi.spyOn(document, "visibilityState", "get").mockReturnValue("visible");
    const fetcher = vi.fn(async () => Response.json({ build: "same" }));
    vi.stubGlobal("fetch", fetcher);
    const onUpdate = vi.fn();
    const stop = watchAppRelease(onUpdate, "same");
    expect(fetcher).not.toHaveBeenCalled();
    online.mockReturnValue(true);
    window.dispatchEvent(new Event("online"));
    await vi.advanceTimersByTimeAsync(1);
    expect(fetcher).toHaveBeenCalledOnce();
    expect(onUpdate).not.toHaveBeenCalled();
    fetcher.mockResolvedValueOnce(new Response("outage", { status: 503 }));
    await vi.advanceTimersByTimeAsync(61_000);
    window.dispatchEvent(new Event("focus"));
    await vi.advanceTimersByTimeAsync(1);
    expect(onUpdate).not.toHaveBeenCalled();
    stop();
  });
});

describe("admin worker activation", () => {
  function registration(state: ServiceWorkerState) {
    const worker = Object.assign(new EventTarget(), { state });
    const reg = {
      installing: worker,
      active: null,
      waiting: null,
    } as unknown as ServiceWorkerRegistration;
    return { worker, reg };
  }

  it("handles an already activated worker and a later activation", async () => {
    const ready = registration("activated");
    await expect(waitForAdminWorker(ready.reg)).resolves.toBe(ready.reg);
    const next = registration("installing");
    const result = waitForAdminWorker(next.reg);
    next.worker.state = "activated";
    next.worker.dispatchEvent(new Event("statechange"));
    await expect(result).resolves.toBe(next.reg);
  });

  it("rejects a redundant worker or a worker that never activates, rather than hanging", async () => {
    vi.useFakeTimers();
    const rejected = registration("redundant");
    await expect(waitForAdminWorker(rejected.reg)).rejects.toThrow("ADMIN_WORKER_REDUNDANT");
    const stalled = registration("installing");
    const failure = expect(waitForAdminWorker(stalled.reg, 100)).rejects.toThrow(
      "ADMIN_WORKER_TIMEOUT",
    );
    await vi.advanceTimersByTimeAsync(100);
    await failure;
  });
});

describe("admin authentication", () => {
  it("distinguishes a genuine signed-out session from a transport failure", async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    auth.verifiedUser.mockResolvedValueOnce(null);
    await expect(ensureSessionUser(client)).resolves.toBeNull();
    client.clear();
    auth.verifiedUser.mockRejectedValueOnce(new Error("Auth temporarily unreachable"));
    await expect(ensureSessionUser(client)).rejects.toThrow("Auth temporarily unreachable");
    client.clear();
  });

  it("rechecks stale cached identity rather than indefinitely accepting it", async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    client.setQueryData(["auth_user"], { id: "old" }, { updatedAt: Date.now() - 360_000 });
    auth.verifiedUser.mockResolvedValueOnce(null);
    await expect(ensureSessionUser(client)).resolves.toBeNull();
    expect(auth.verifiedUser).toHaveBeenCalledOnce();
    client.clear();
  });
});

describe("stale file recovery", () => {
  it("does not reload an offline device or one where reload throttling cannot be persisted", () => {
    const reload = vi.fn();
    vi.spyOn(window, "location", "get").mockReturnValue({ ...window.location, reload } as Location);
    const online = vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    expect(reloadForNewBuild()).toBe(false);
    online.mockReturnValue(true);
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("blocked storage");
    });
    expect(reloadForNewBuild()).toBe(false);
    expect(reload).not.toHaveBeenCalled();
  });
});
