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

/** Routes fetch calls by "METHOD /path" (query string ignored); unmatched calls fail the test. */
export function mockFetch(routes: Record<string, Handler>) {
  const fn = vi.fn(async (input: RequestInfo | URL, init: RequestInit = {}) => {
    const url = new URL(String(input), "http://localhost");
    const key = `${init.method ?? "GET"} ${url.pathname}`;
    const handler = routes[key];
    if (!handler) throw new Error(`Unexpected request: ${key}`);
    return handler(url, init);
  });
  vi.stubGlobal("fetch", fn);
  return fn;
}
