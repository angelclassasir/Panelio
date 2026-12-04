/**
 * Storage adapter.
 *
 * Everything the app persists goes through this object, so replacing the
 * backend (IndexedDB, remote sync, encrypted store, ...) only requires editing
 * this file: `storage.get`, `storage.set` and `storage.remove` are the contract.
 *
 * The default implementation uses `localStorage` and falls back to an in-memory
 * map when it is unavailable (private mode, blocked cookies) or full. In that
 * case a warning is emitted once so the UI can tell the reader that progress
 * will not survive a reload.
 */
const PREFIX = "panelio:";
const memory = new Map<string, string>();

let backend: Storage | null | undefined;
let warned = false;
const warningListeners = new Set<() => void>();

function notifyFailure(): void {
  if (warned) return;
  warned = true;
  for (const listener of warningListeners) listener();
}

/** Calls `listener` once when storage stops working. Returns an unsubscribe function. */
export function onStorageWarning(listener: () => void): () => void {
  if (warned) {
    listener();
    return () => undefined;
  }

  warningListeners.add(listener);
  return () => {
    warningListeners.delete(listener);
  };
}

function getBackend(): Storage | null {
  if (backend !== undefined) return backend;

  try {
    const probe = `${PREFIX}__probe__`;
    window.localStorage.setItem(probe, "1");
    window.localStorage.removeItem(probe);
    backend = window.localStorage;
  } catch {
    backend = null;
    notifyFailure();
  }

  return backend;
}

function readRaw(key: string): string | null {
  const store = getBackend();
  if (!store) return memory.get(key) ?? null;

  try {
    return store.getItem(key);
  } catch {
    return memory.get(key) ?? null;
  }
}

function writeRaw(key: string, value: string): void {
  const store = getBackend();
  if (store) {
    try {
      store.setItem(key, value);
      return;
    } catch {
      notifyFailure();
      // Fall through to memory so the session keeps working.
    }
  }
  memory.set(key, value);
}

function removeRaw(key: string): void {
  const store = getBackend();
  if (store) {
    try {
      store.removeItem(key);
    } catch {
      // Nothing else to clean up.
    }
  }
  memory.delete(key);
}

export interface StorageAdapter {
  /** Reads a JSON value, returning `fallback` when missing or unreadable. */
  get<T>(key: string, fallback: T): T;
  /** Serializes and stores a value. Never throws. */
  set(key: string, value: unknown): void;
  /** Removes a value. Never throws. */
  remove(key: string): void;
}

export const storage: StorageAdapter = {
  get<T>(key: string, fallback: T): T {
    const raw = readRaw(PREFIX + key);
    if (raw === null) return fallback;

    try {
      return JSON.parse(raw) as T;
    } catch {
      return fallback;
    }
  },

  set(key: string, value: unknown): void {
    try {
      writeRaw(PREFIX + key, JSON.stringify(value));
    } catch {
      // Unserializable value: ignore instead of breaking the reader.
    }
  },

  remove(key: string): void {
    removeRaw(PREFIX + key);
  },
};
