import fs from "node:fs";
import path from "node:path";

export interface MockFetchCall {
  url: string;
  method: string;
  headers: Record<string, string>;
  bodyText: string;
}

export type MockLlmHandler = (
  url: string,
  init: RequestInit | undefined,
  call: MockFetchCall
) => Promise<Response> | Response;

export class MemoryStorage implements Storage {
  private store = new Map<string, string>();
  public maxBytes = Number.POSITIVE_INFINITY;

  get length(): number {
    return this.store.size;
  }

  clear(): void {
    this.store.clear();
  }

  getItem(key: string): string | null {
    return this.store.has(key) ? this.store.get(key)! : null;
  }

  key(index: number): string | null {
    return Array.from(this.store.keys())[index] ?? null;
  }

  removeItem(key: string): void {
    this.store.delete(key);
  }

  setItem(key: string, value: string): void {
    const str = String(value);
    let nextBytes = 0;
    for (const [k, v] of this.store.entries()) {
      if (k !== key) nextBytes += k.length + v.length;
    }
    nextBytes += key.length + str.length;
    if (nextBytes > this.maxBytes) {
      const err = new DOMException("QuotaExceededError", "QuotaExceededError");
      throw err;
    }
    this.store.set(key, str);
  }
}

export interface OfflineTestEnv {
  storage: MemoryStorage;
  fetchCalls: MockFetchCall[];
  setLlmHandler: (handler: MockLlmHandler | null) => void;
  reset: () => void;
}

export function installOfflineTestEnv(publicDir: string): OfflineTestEnv {
  const storage = new MemoryStorage();
  const fetchCalls: MockFetchCall[] = [];
  let llmHandler: MockLlmHandler | null = null;

  (globalThis as any).localStorage = storage;

  if (typeof (globalThis as any).document === "undefined") {
    const noopCtx = new Proxy(
      {
        measureText: (t: string) => ({ width: t.length * 12 }),
        createLinearGradient: () => ({ addColorStop: () => {} }),
        createRadialGradient: () => ({ addColorStop: () => {} }),
      },
      {
        get(target: any, prop: string) {
          if (prop in target) return target[prop];
          return () => {};
        },
      }
    );
    (globalThis as any).document = {
      createElement: () => ({
        width: 800,
        height: 600,
        getContext: () => noopCtx,
        toDataURL: () => "data:image/jpeg;base64,MOCK_CANVAS",
      }),
    };
  }
  if (typeof (globalThis as any).Image === "undefined") {
    (globalThis as any).Image = class MockImage {
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      set src(_v: string) {
        queueMicrotask(() => this.onerror?.());
      }
    };
  }

  (globalThis as any).fetch = async (input: string | URL | Request, init?: RequestInit): Promise<Response> => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;

    // Serve local static public assets from disk (offline, zero real network)
    if (url.startsWith("./") || url.startsWith("/")) {
      const rel = url.replace(/^\.?\//, "");
      const fullPath = path.resolve(publicDir, rel);
      if (fs.existsSync(fullPath) && fs.statSync(fullPath).isFile()) {
        const text = fs.readFileSync(fullPath, "utf-8");
        return new Response(text, {
          status: 200,
          headers: { "Content-Type": fullPath.endsWith(".json") ? "application/json" : "text/plain; charset=utf-8" },
        });
      }
      return new Response("Not Found", { status: 404 });
    }

    // Intercept external HTTP(S) LLM calls: NEVER allow real network traffic
    const rawHeaders = init?.headers;
    const headers: Record<string, string> = {};
    if (rawHeaders instanceof Headers) {
      rawHeaders.forEach((v, k) => {
        headers[k.toLowerCase()] = v;
      });
    } else if (Array.isArray(rawHeaders)) {
      for (const [k, v] of rawHeaders) headers[k.toLowerCase()] = v;
    } else if (rawHeaders && typeof rawHeaders === "object") {
      for (const [k, v] of Object.entries(rawHeaders)) {
        headers[k.toLowerCase()] = String(v);
      }
    }

    const call: MockFetchCall = {
      url,
      method: (init?.method || "GET").toUpperCase(),
      headers,
      bodyText: typeof init?.body === "string" ? init.body : "",
    };
    fetchCalls.push(call);

    if (llmHandler) {
      return llmHandler(url, init, call);
    }

    throw new Error(`[OfflineTestEnv] Blocked real network request to ${url}`);
  };

  return {
    storage,
    fetchCalls,
    setLlmHandler(handler) {
      llmHandler = handler;
    },
    reset() {
      storage.clear();
      storage.maxBytes = Number.POSITIVE_INFINITY;
      fetchCalls.length = 0;
      llmHandler = null;
    },
  };
}
