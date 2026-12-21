import { describe, expect, it } from "vitest";
import {
  DEFAULT_ESTATE_ORIGIN,
  ESTATE_PREFIXES,
  parseRouteOrigins,
  prefixForPath,
  resolveEstateRoute,
  upstreamUrlFor,
} from "./estate-router";

describe("estate front-door router", () => {
  it("routes every estate prefix to the GitHub Pages origin by default", () => {
    for (const prefix of ESTATE_PREFIXES) {
      expect(resolveEstateRoute(`${prefix}/child/page`)).toEqual({
        prefix,
        origin: DEFAULT_ESTATE_ORIGIN,
      });
    }
  });

  it("leaves front-door and non-estate paths to the front door", () => {
    expect(resolveEstateRoute("/")).toBeNull();
    expect(resolveEstateRoute("/unknown/")).toBeNull();
    expect(resolveEstateRoute("/publications-extra/x")).toBeNull();
    expect(prefixForPath("/about")).toBeNull();
  });

  it("accepts per-prefix origin overrides", () => {
    const overrides = parseRouteOrigins(
      JSON.stringify({ "/cnml": "https://cnml.pages.dev/" }),
    );
    expect(resolveEstateRoute("/cnml/index.html", overrides)).toEqual({
      prefix: "/cnml",
      origin: "https://cnml.pages.dev",
    });
    expect(resolveEstateRoute("/publications/x", overrides)).toEqual({
      prefix: "/publications",
      origin: DEFAULT_ESTATE_ORIGIN,
    });
  });

  it("accepts an override object and rejects malformed values", () => {
    expect(parseRouteOrigins({ recs: "https://recs.pages.dev" })).toEqual({
      "/recs": "https://recs.pages.dev",
    });
    expect(parseRouteOrigins("{not json")).toEqual({});
    expect(parseRouteOrigins({ "/recs": "not-a-url" })).toEqual({});
    expect(parseRouteOrigins(null)).toEqual({});
  });

  it("preserves path and query in the upstream URL", () => {
    const route = resolveEstateRoute("/publications/foo");
    expect(route).not.toBeNull();
    expect(upstreamUrlFor("/publications/foo", "?q=bar&page=2", route!)).toBe(
      "https://oimlsmart.github.io/publications/foo?q=bar&page=2",
    );
  });

  it("strips the public prefix for root-mounted Pages projects", () => {
    const route = resolveEstateRoute("/publications/foo", {
      "/publications": "https://publications-ae1.pages.dev",
    });
    expect(route).not.toBeNull();
    expect(upstreamUrlFor("/publications/foo", "?q=bar", route!)).toBe(
      "https://publications-ae1.pages.dev/foo?q=bar",
    );
    expect(
      upstreamUrlFor("/publications/", "", {
        prefix: "/publications",
        origin: "https://publications-ae1.pages.dev",
      }),
    ).toBe("https://publications-ae1.pages.dev/");
  });
});
