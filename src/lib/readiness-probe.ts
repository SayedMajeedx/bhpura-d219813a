type Probe = {
  status: "healthy" | "degraded" | "failed" | "unknown";
  database: "up" | "down" | "unknown";
  latencyMs: number | null;
};
const unknown: Probe = { status: "unknown", database: "unknown", latencyMs: null };

function parseProbe(value: unknown): Probe | null {
  if (!value || typeof value !== "object") return null;
  const { status, database, latencyMs } = value as Record<string, unknown>;
  if (status !== "healthy" && status !== "degraded" && status !== "failed") return null;
  if (database !== "up" && database !== "down") return null;
  if (typeof latencyMs !== "number" || !Number.isFinite(latencyMs) || latencyMs < 0) return null;
  return { status, database, latencyMs };
}

/** One bounded retry for transient failures, preserving the health log if the probe is unreachable. */
export async function probePlatformReadiness(
  fetcher = fetch,
  delay = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)),
): Promise<{ readiness: Probe; readyOk: boolean }> {
  let last: Probe = unknown;
  for (let attempt = 0; attempt < 2; attempt++) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 4_500);
    let retry = false;
    try {
      const response = await fetcher("/api/health/ready", {
        cache: "no-store",
        signal: controller.signal,
      });
      const parsed = await response.json().catch(() => null);
      last = parseProbe(parsed) ?? unknown;
      if (response.ok && last.status === "healthy" && last.database === "up")
        return { readiness: last, readyOk: true };
      retry = [502, 503, 504].includes(response.status);
    } catch {
      last = unknown;
      retry = true;
    } finally {
      clearTimeout(timeout);
    }
    if (!retry || attempt === 1) break;
    await delay(250);
  }
  return { readiness: last, readyOk: false };
}
