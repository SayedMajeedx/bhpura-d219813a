import { useSyncExternalStore } from "react";

export function browserOnline(): boolean {
  return typeof window === "undefined" || navigator.onLine !== false;
}

function subscribe(listener: () => void) {
  window.addEventListener("online", listener);
  window.addEventListener("offline", listener);
  return () => {
    window.removeEventListener("online", listener);
    window.removeEventListener("offline", listener);
  };
}

/** Browser connectivity is a hint, not proof that the API is reachable. */
export function useBrowserOnline() {
  return useSyncExternalStore(subscribe, browserOnline, () => true);
}

/** Do not queue new writes while offline; an explicit retry is the user's decision. */
export const immediateMutationDefaults = {
  networkMode: "always" as const,
  retry: false,
  onMutate: () => {
    if (!browserOnline()) throw new Error("OFFLINE_WRITE");
  },
};
