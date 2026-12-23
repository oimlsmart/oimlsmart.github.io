import { afterEach, describe, expect, it, vi } from "vitest";
import { onRequest } from "../../functions/_middleware.ts";

const originalFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = originalFetch;
});

describe("front-door middleware", () => {
  it("proxies estate prefixes and preserves path and query", async () => {
    const fetchMock = vi.fn(async () => new Response("child", { status: 200 }));
    globalThis.fetch = fetchMock as unknown as typeof fetch;
    const next = vi.fn(async () => new Response("front", { status: 200 }));
    const response = await onRequest({
      request: new Request("https://www.oimlsmart.org/publications/foo?x=1"),
      env: {},
      next,
    });
    expect(await response.text()).toBe("child");
    const [url] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://oimlsmart.github.io/publications/foo?x=1");
    expect(next).not.toHaveBeenCalled();
  });

  it("redirects legacy bulletin-data paths to the Bulletin platform", async () => {
    const next = vi.fn(async () => new Response("front"));
    const response = await onRequest({
      request: new Request("https://oimlsmart.org/bulletin-data/issue.pdf"),
      env: {},
      next,
    });
    expect(response.status).toBe(301);
    expect(response.headers.get("location")).toBe("https://bulletin.oimlsmart.org/");
    expect(next).not.toHaveBeenCalled();
  });

  it("serves the API catalog with the RFC 9727 media type", async () => {
    const next = vi.fn(async () =>
      new Response('{"linkset":[]}', {
        status: 200,
        headers: { "content-type": "application/octet-stream" },
      }),
    );
    const response = await onRequest({
      request: new Request("https://www.oimlsmart.org/.well-known/api-catalog"),
      env: {},
      next,
    });
    expect(response.headers.get("content-type")).toBe("application/linkset+json");
    expect(await response.text()).toBe('{"linkset":[]}');
    expect(next).toHaveBeenCalled();
  });

  it("falls through to the front door for unmatched paths", async () => {
    const fetchMock = vi.fn();
    globalThis.fetch = fetchMock as unknown as typeof fetch;
    const next = vi.fn(async () => new Response("front", { status: 200 }));
    const response = await onRequest({
      request: new Request("https://www.oimlsmart.org/about"),
      env: {},
      next,
    });
    expect(await response.text()).toBe("front");
    expect(fetchMock).not.toHaveBeenCalled();
    expect(next).toHaveBeenCalled();
  });

  it("uses an override origin and rewrites upstream redirects", async () => {
    globalThis.fetch = vi.fn(async () =>
      new Response(null, {
        status: 301,
        headers: { location: "https://cnml.pages.dev/cnml/new/" },
      }),
    ) as unknown as typeof fetch;
    const response = await onRequest({
      request: new Request("https://www.oimlsmart.org/cnml/old"),
      env: { ESTATE_ROUTE_ORIGINS: JSON.stringify({ "/cnml": "https://cnml.pages.dev" }) },
      next: async () => new Response("unused"),
    });
    expect(response.status).toBe(301);
    expect(response.headers.get("location")).toBe("/cnml/new/");
  });

  it("restores the route prefix on pages.dev redirects that omit it", async () => {
    globalThis.fetch = vi.fn(async () =>
      new Response(null, {
        status: 308,
        headers: { location: "https://studio-at0.pages.dev/view/" },
      }),
    ) as unknown as typeof fetch;
    const response = await onRequest({
      request: new Request("https://www.oimlsmart.org/studio/view"),
      env: { ESTATE_ROUTE_ORIGINS: JSON.stringify({ "/studio": "https://studio-at0.pages.dev" }) },
      next: async () => new Response("unused"),
    });
    expect(response.status).toBe(308);
    expect(response.headers.get("location")).toBe("/studio/view/");
  });

  it("serves proxied MCP cards as JSON", async () => {
    globalThis.fetch = vi.fn(async () =>
      new Response("{}", {
        status: 200,
        headers: { "content-type": "application/octet-stream" },
      }),
    ) as unknown as typeof fetch;
    const response = await onRequest({
      request: new Request("https://www.oimlsmart.org/publications/.well-known/mcp"),
      env: { ESTATE_ROUTE_ORIGINS: JSON.stringify({ "/publications": "https://publications.pages.dev" }) },
      next: async () => new Response("unused"),
    });
    expect(response.headers.get("content-type")).toBe("application/json");
  });

  it("falls back to the front door when the upstream fetch fails", async () => {
    globalThis.fetch = vi.fn(async () => {
      throw new Error("upstream unavailable");
    }) as unknown as typeof fetch;
    const next = vi.fn(async () => new Response("front", { status: 200 }));
    const response = await onRequest({
      request: new Request("https://www.oimlsmart.org/recs/"),
      env: {},
      next,
    });
    expect(await response.text()).toBe("front");
    expect(next).toHaveBeenCalled();
  });
});
