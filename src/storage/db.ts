import { defaultSettings, type Database } from "../model/types";

const KEY = "little-steps-v1";
const DB_NAME = "little-steps";
const STORE = "kv";

export function emptyDatabase(): Database {
  return {
    schema_version: 1,
    parent: { pin: null, settings: defaultSettings() },
    profiles: [],
    active_id: null,
  };
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function idbGet(): Promise<Database | null> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, "readonly");
    const request = tx.objectStore(STORE).get("root");
    request.onsuccess = () => resolve((request.result as Database | undefined) ?? null);
    request.onerror = () => reject(request.error);
  });
}

async function idbSet(data: Database): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    tx.objectStore(STORE).put(data, "root");
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function loadDB(): Promise<Database> {
  try {
    const stored = await idbGet();
    if (stored?.schema_version === 1) return stored;
  } catch {
    /* IndexedDB can be unavailable; localStorage is the backup. */
  }
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Database;
      if (parsed?.schema_version === 1) return parsed;
    }
  } catch {
    /* ignore broken storage */
  }
  return emptyDatabase();
}

export async function saveDB(data: Database): Promise<void> {
  try {
    localStorage.setItem(KEY, JSON.stringify(data));
  } catch {
    /* quota */
  }
  try {
    await idbSet(data);
  } catch {
    /* the localStorage copy is enough to keep playing */
  }
  try {
    await navigator.storage?.persist?.();
  } catch {
    /* persistence is a request, not a guarantee */
  }
}
