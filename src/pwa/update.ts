/** sessionStorage key used to stop a reload loop after a service worker update. */
export const SW_RELOAD_GUARD_KEY = "little-steps:sw-reload-at";

/** Ignore a second controllerchange reload inside this window. */
export const SW_RELOAD_GUARD_MS = 15_000;

export type ReloadStorage = Pick<Storage, "getItem" | "setItem">;

export function hadServiceWorkerController(serviceWorker: { controller: unknown } | null | undefined): boolean {
  return Boolean(serviceWorker?.controller);
}

/** Reload only when a new worker replaces an existing controller, never on first install. */
export function shouldReloadForControllerChange(hadController: boolean): boolean {
  return hadController;
}

export function readReloadStamp(storage: ReloadStorage | null | undefined): number {
  if (!storage) return 0;
  try {
    const raw = storage.getItem(SW_RELOAD_GUARD_KEY);
    const value = raw ? Number(raw) : 0;
    return Number.isFinite(value) ? value : 0;
  } catch {
    return 0;
  }
}

export function writeReloadStamp(storage: ReloadStorage | null | undefined, now: number): void {
  if (!storage) return;
  try {
    storage.setItem(SW_RELOAD_GUARD_KEY, String(now));
  } catch {
    /* private mode or blocked storage */
  }
}

export function shouldSkipReloadLoop(now: number, lastReloadAt: number, windowMs = SW_RELOAD_GUARD_MS): boolean {
  return lastReloadAt > 0 && now - lastReloadAt < windowMs;
}

type ServiceWorkerLike = {
  controller: unknown;
  addEventListener: (type: "controllerchange", listener: () => void) => void;
  removeEventListener: (type: "controllerchange", listener: () => void) => void;
};

/**
 * Reload once when a newly activated service worker takes control of a page that
 * already had a controller. The first install claims the page without reloading.
 */
export function attachServiceWorkerReload(options: {
  serviceWorker: ServiceWorkerLike;
  reload: () => void;
  now?: () => number;
  storage?: ReloadStorage | null;
}): () => void {
  const now = options.now ?? Date.now;
  let hadController = hadServiceWorkerController(options.serviceWorker);
  let reloading = false;

  const onControllerChange = () => {
    if (!shouldReloadForControllerChange(hadController)) {
      hadController = true;
      return;
    }
    if (reloading) return;
    const stampedAt = now();
    if (shouldSkipReloadLoop(stampedAt, readReloadStamp(options.storage))) return;
    reloading = true;
    writeReloadStamp(options.storage, stampedAt);
    options.reload();
  };

  options.serviceWorker.addEventListener("controllerchange", onControllerChange);
  return () => options.serviceWorker.removeEventListener("controllerchange", onControllerChange);
}

type VisibilityDocument = {
  visibilityState: DocumentVisibilityState | string;
  addEventListener: (type: "visibilitychange", listener: () => void) => void;
  removeEventListener: (type: "visibilitychange", listener: () => void) => void;
};

type PageShowWindow = {
  addEventListener: (type: "pageshow", listener: () => void) => void;
  removeEventListener: (type: "pageshow", listener: () => void) => void;
};

/** Ask the browser to look for a new service worker. Offline failures are ignored. */
export function checkForServiceWorkerUpdate(registration: { update: () => Promise<unknown> }): void {
  void registration.update().catch(() => {
    /* offline or the update check was interrupted */
  });
}

/**
 * Recheck for a new deploy when a background tab or installed PWA becomes visible
 * again, including restores from the back-forward cache.
 */
export function watchForServiceWorkerUpdates(options: {
  registration: { update: () => Promise<unknown> };
  document: VisibilityDocument;
  window?: PageShowWindow;
}): () => void {
  const checkIfVisible = () => {
    if (options.document.visibilityState !== "visible") return;
    checkForServiceWorkerUpdate(options.registration);
  };

  options.document.addEventListener("visibilitychange", checkIfVisible);
  options.window?.addEventListener("pageshow", checkIfVisible);

  return () => {
    options.document.removeEventListener("visibilitychange", checkIfVisible);
    options.window?.removeEventListener("pageshow", checkIfVisible);
  };
}
