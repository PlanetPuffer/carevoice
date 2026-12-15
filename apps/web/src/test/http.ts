import { vi } from "vitest";

export function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

export function problem(status: number, title: string, detail: string, errors?: Record<string, string>) {
  return new Response(JSON.stringify({ type: "about:blank", status, title, detail, errors }), {
    status,
    headers: { "Content-Type": "application/problem+json" },
  });
}

type Handler = (url: URL, init: RequestInit) => Response | Promise<Response>;

type FetchFn = (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;

/** An XMLHttpRequest stand-in that sends through the mocked fetch, so uploads share the same routes. */
function fakeXhr(send: FetchFn) {
  return class FakeXMLHttpRequest {
    upload: { onprogress: ((event: Partial<ProgressEvent>) => void) | null } = { onprogress: null };
    onload: (() => void) | null = null;
    onerror: (() => void) | null = null;
    onabort: (() => void) | null = null;
    status = 0;
    statusText = "";
    responseText = "";
    private method = "GET";
    private url = "";
    private aborted = false;
    private requestHeaders = new Headers();
    private responseHeaders = new Headers();

    open(method: string, url: string) {
      this.method = method;
      this.url = url;
    }

    setRequestHeader(name: string, value: string) {
      this.requestHeaders.set(name, value);
    }

    getResponseHeader(name: string) {
      return this.responseHeaders.get(name);
    }

    abort() {
      this.aborted = true;
      this.onabort?.();
    }

    send(body: XMLHttpRequestBodyInit) {
      void (async () => {
        try {
          const response = await send(this.url, { method: this.method, headers: this.requestHeaders, body });
          if (this.aborted) return;
          this.upload.onprogress?.({ lengthComputable: true, loaded: 1, total: 2 });
          this.upload.onprogress?.({ lengthComputable: true, loaded: 2, total: 2 });
          this.status = response.status;
          this.statusText = response.statusText;
          this.responseHeaders = response.headers;
          this.responseText = await response.text();
          this.onload?.();
        } catch {
          if (!this.aborted) this.onerror?.();
        }
      })();
    }
  };
}

/** Routes fetch and XMLHttpRequest calls by "METHOD /path" (query string ignored); unmatched calls fail the test. */
export function mockFetch(routes: Record<string, Handler>) {
  const fn = vi.fn(async (input: RequestInfo | URL, init: RequestInit = {}) => {
    const url = new URL(String(input), "http://localhost");
    const key = `${init.method ?? "GET"} ${url.pathname}`;
    const handler = routes[key];
    if (!handler) throw new Error(`Unexpected request: ${key}`);
    return handler(url, init);
  });
  vi.stubGlobal("fetch", fn);
  vi.stubGlobal("XMLHttpRequest", fakeXhr(fn));
  return fn;
}
