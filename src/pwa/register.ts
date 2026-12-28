import { registerSW } from "virtual:pwa-register";
import { attachServiceWorkerReload, watchForServiceWorkerUpdates } from "./update";

/** Register the offline worker and reload when a newer version takes control. */
export function registerLittleStepsSW(): void {
  if (!("serviceWorker" in navigator)) return;

  let storage: Storage | null = null;
  try {
    storage = window.sessionStorage;
  } catch {
    storage = null;
  }

  attachServiceWorkerReload({
    serviceWorker: navigator.serviceWorker,
    reload: () => window.location.reload(),
    storage,
  });

  registerSW({
    immediate: true,
    onRegisteredSW(_swUrl, registration) {
      if (!registration) return;
      watchForServiceWorkerUpdates({
        registration,
        document,
        window,
      });
    },
  });
}
