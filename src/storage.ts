/**
 * Storage adapter. Swappable later (e.g. IndexedDB or remote sync) by replacing
 * this object; the rest of the app only uses `storage.get` / `storage.set`.
 *
 * localStorage is probed once. When it is unavailable (private mode, disabled,
 * quota errors) values are kept in memory for the session instead of throwing.
 */
const PREFIX = "panelio:";
const memory = new Map<string, string>();

let backend: Storage | null | undefined;

function getBackend(): Storage | null {
  if (backend !== undefined) return backend;

  try {
    const probe = `${PREFIX}__probe__`;
    window.localStorage.setItem(probe, "1");
    window.localStorage.removeItem(probe);
    backend = window.localStorage;
  } catch {
    backend = null;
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
      // Ignore: nothing else to clean up.
    }
  }
  memory.delete(key);
}

export interface StorageAdapter {
  get<T>(key: string, fallback: T): T;
  set(key: string, value: unknown): void;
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
