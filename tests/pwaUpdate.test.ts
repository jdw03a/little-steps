import { describe, expect, it, vi } from "vitest";
import {
  SW_RELOAD_GUARD_KEY,
  SW_RELOAD_GUARD_MS,
  attachServiceWorkerReload,
  checkForServiceWorkerUpdate,
  hadServiceWorkerController,
  readReloadStamp,
  shouldReloadForControllerChange,
  shouldSkipReloadLoop,
  watchForServiceWorkerUpdates,
  writeReloadStamp,
} from "../src/pwa/update";

function memoryStorage(initial: Record<string, string> = {}) {
  const data = { ...initial };
  return {
    getItem(key: string) {
      return data[key] ?? null;
    },
    setItem(key: string, value: string) {
      data[key] = value;
    },
    data,
  };
}

function fakeServiceWorker(controller: unknown) {
  const listeners = new Set<() => void>();
  return {
    controller,
    addEventListener(_type: "controllerchange", listener: () => void) {
      listeners.add(listener);
    },
    removeEventListener(_type: "controllerchange", listener: () => void) {
      listeners.delete(listener);
    },
    dispatch() {
      for (const listener of listeners) listener();
    },
    listenerCount() {
      return listeners.size;
    },
  };
}

describe("service worker reload guards", () => {
  it("treats a missing controller as a first install", () => {
    expect(hadServiceWorkerController(undefined)).toBe(false);
    expect(hadServiceWorkerController({ controller: null })).toBe(false);
    expect(hadServiceWorkerController({ controller: {} })).toBe(true);
    expect(shouldReloadForControllerChange(false)).toBe(false);
    expect(shouldReloadForControllerChange(true)).toBe(true);
  });

  it("does not reload when the first service worker claims the page", () => {
    const reload = vi.fn();
    const worker = fakeServiceWorker(null);
    attachServiceWorkerReload({ serviceWorker: worker, reload, storage: memoryStorage() });
    worker.dispatch();
    expect(reload).not.toHaveBeenCalled();
  });

  it("reloads when a new service worker takes control over an existing one", () => {
    const reload = vi.fn();
    const storage = memoryStorage();
    const worker = fakeServiceWorker({});
    attachServiceWorkerReload({
      serviceWorker: worker,
      reload,
      storage,
      now: () => 1_000,
    });
    worker.dispatch();
    expect(reload).toHaveBeenCalledTimes(1);
    expect(storage.data[SW_RELOAD_GUARD_KEY]).toBe("1000");
  });

  it("reloads a later update after the first install claimed the page", () => {
    const reload = vi.fn();
    const worker = fakeServiceWorker(null);
    attachServiceWorkerReload({ serviceWorker: worker, reload, storage: memoryStorage(), now: () => 5_000 });
    worker.dispatch();
    expect(reload).not.toHaveBeenCalled();
    worker.dispatch();
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it("does not reload again inside the loop-guard window", () => {
    const reload = vi.fn();
    const storage = memoryStorage({ [SW_RELOAD_GUARD_KEY]: "1000" });
    const worker = fakeServiceWorker({});
    attachServiceWorkerReload({
      serviceWorker: worker,
      reload,
      storage,
      now: () => 1000 + SW_RELOAD_GUARD_MS - 1,
    });
    worker.dispatch();
    expect(reload).not.toHaveBeenCalled();
  });

  it("allows another reload after the loop-guard window", () => {
    expect(shouldSkipReloadLoop(20_000, 1_000, SW_RELOAD_GUARD_MS)).toBe(false);
    const reload = vi.fn();
    const storage = memoryStorage({ [SW_RELOAD_GUARD_KEY]: "1000" });
    const worker = fakeServiceWorker({});
    attachServiceWorkerReload({
      serviceWorker: worker,
      reload,
      storage,
      now: () => 1000 + SW_RELOAD_GUARD_MS,
    });
    worker.dispatch();
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it("ignores a second controllerchange on the same page", () => {
    const reload = vi.fn();
    const worker = fakeServiceWorker({});
    attachServiceWorkerReload({ serviceWorker: worker, reload, storage: memoryStorage(), now: () => 50 });
    worker.dispatch();
    worker.dispatch();
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it("keeps going when session storage is blocked", () => {
    const storage = {
      getItem() {
        throw new Error("blocked");
      },
      setItem() {
        throw new Error("blocked");
      },
    };
    expect(readReloadStamp(storage)).toBe(0);
    writeReloadStamp(storage, 9);
    const reload = vi.fn();
    const worker = fakeServiceWorker({});
    attachServiceWorkerReload({ serviceWorker: worker, reload, storage, now: () => 9 });
    worker.dispatch();
    expect(reload).toHaveBeenCalledTimes(1);
  });
});

describe("returning tab update checks", () => {
  it("checks for a new service worker when the page becomes visible", async () => {
    const update = vi.fn(() => Promise.resolve());
    const listeners = new Map<string, () => void>();
    const document = {
      visibilityState: "hidden",
      addEventListener(type: "visibilitychange", listener: () => void) {
        listeners.set(type, listener);
      },
      removeEventListener(type: "visibilitychange") {
        listeners.delete(type);
      },
    };
    watchForServiceWorkerUpdates({ registration: { update }, document });
    listeners.get("visibilitychange")?.();
    expect(update).not.toHaveBeenCalled();
    document.visibilityState = "visible";
    listeners.get("visibilitychange")?.();
    expect(update).toHaveBeenCalledTimes(1);
  });

  it("checks again when a restored page is shown", () => {
    const update = vi.fn(() => Promise.resolve());
    const documentListeners = new Map<string, () => void>();
    const windowListeners = new Map<string, () => void>();
    watchForServiceWorkerUpdates({
      registration: { update },
      document: {
        visibilityState: "visible",
        addEventListener(type: "visibilitychange", listener: () => void) {
          documentListeners.set(type, listener);
        },
        removeEventListener(type: "visibilitychange") {
          documentListeners.delete(type);
        },
      },
      window: {
        addEventListener(type: "pageshow", listener: () => void) {
          windowListeners.set(type, listener);
        },
        removeEventListener(type: "pageshow") {
          windowListeners.delete(type);
        },
      },
    });
    windowListeners.get("pageshow")?.();
    expect(update).toHaveBeenCalledTimes(1);
  });

  it("ignores update errors while offline", async () => {
    const update = vi.fn(() => Promise.reject(new Error("offline")));
    expect(() => checkForServiceWorkerUpdate({ update })).not.toThrow();
    await Promise.resolve();
    expect(update).toHaveBeenCalledTimes(1);
  });
});
