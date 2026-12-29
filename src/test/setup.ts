import "@testing-library/jest-dom";

function createMemoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      const normalized = String(key);
      return store.has(normalized) ? store.get(normalized)! : null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(String(key));
    },
    setItem(key: string, value: string) {
      store.set(String(key), String(value));
    },
  };
}

function isWorkingStorage(candidate: unknown): candidate is Storage {
  if (!candidate || typeof candidate !== "object") return false;
  const s = candidate as Partial<Storage>;
  return (
    typeof s.clear === "function" &&
    typeof s.getItem === "function" &&
    typeof s.setItem === "function" &&
    typeof s.removeItem === "function"
  );
}

function readStorageSafely(
  target: object,
  name: "localStorage" | "sessionStorage",
): Storage | undefined {
  const desc = Object.getOwnPropertyDescriptor(target, name);
  if (desc && typeof desc.get === "function" && desc.value === undefined) {
    // Node 25+ defines an experimental getter on globalThis that warns & returns undefined without --localstorage-file
    try {
      const val = (target as Record<string, unknown>)[name];
      return isWorkingStorage(val) ? val : undefined;
    } catch {
      return undefined;
    }
  }
  try {
    const val = (target as Record<string, unknown>)[name];
    return isWorkingStorage(val) ? val : undefined;
  } catch {
    return undefined;
  }
}

function ensureStorage(name: "localStorage" | "sessionStorage") {
  const existing =
    readStorageSafely(window, name) ?? readStorageSafely(globalThis, name);
  const storage = existing ?? createMemoryStorage();

  for (const target of [window, globalThis]) {
    if (!readStorageSafely(target, name)) {
      Object.defineProperty(target, name, {
        configurable: true,
        writable: true,
        value: storage,
      });
    }
  }
}

ensureStorage("localStorage");
ensureStorage("sessionStorage");

Object.defineProperty(window, "matchMedia", {
  writable: true,
  value: (query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => {},
  }),
});
