/** Wait for a worker's activation, including refusal/redundancy and a bounded timeout. */
export function waitForAdminWorker(
  registration: ServiceWorkerRegistration,
  timeoutMs = 10_000,
): Promise<ServiceWorkerRegistration> {
  if (registration.active?.state === "activated") {
    return Promise.resolve(registration);
  }
  const worker = registration.installing ?? registration.waiting ?? registration.active;
  if (!worker) return Promise.reject(new Error("ADMIN_WORKER_UNAVAILABLE"));

  return new Promise((resolve, reject) => {
    const finish = (error?: Error) => {
      clearTimeout(timer);
      worker.removeEventListener("statechange", onStateChange);
      if (error) reject(error);
      else resolve(registration);
    };
    const onStateChange = () => {
      if (worker.state === "activated") finish();
      else if (worker.state === "redundant") finish(new Error("ADMIN_WORKER_REDUNDANT"));
    };
    const timer = setTimeout(() => finish(new Error("ADMIN_WORKER_TIMEOUT")), timeoutMs);
    worker.addEventListener("statechange", onStateChange);
    onStateChange();
  });
}
