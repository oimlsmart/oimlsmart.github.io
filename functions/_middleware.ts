import {
  parseRouteOrigins,
  resolveEstateRoute,
  upstreamUrlFor,
} from "../src/lib/estate-router.ts";

export interface EstateMiddlewareContext {
  request: Request;
  env?: Record<string, unknown>;
  next: () => Promise<Response>;
}

/**
 * Front-door path router for the static estate. Matched prefixes are
 * proxied to the per-site Pages project (or the GitHub Pages origin
 * while the migration warms); everything else falls through to the
 * front-door assets.
 */
export async function onRequest(
  context: EstateMiddlewareContext,
): Promise<Response> {
  const url = new URL(context.request.url);
  if (url.pathname === "/bulletin-data" || url.pathname.startsWith("/bulletin-data/")) {
    return Response.redirect("https://bulletin.oimlsmart.org/", 301);
  }
  if (url.pathname === "/.well-known/api-catalog") {
    // Pages serves this extensionless file as application/octet-stream and
    // ignores a Content-Type override in _headers; RFC 9727 requires
    // application/linkset+json.
    const response = await context.next();
    const headers = new Headers(response.headers);
    headers.set("content-type", "application/linkset+json");
    return new Response(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers,
    });
  }
  const overrides = parseRouteOrigins(context.env?.ESTATE_ROUTE_ORIGINS);
  const route = resolveEstateRoute(url.pathname, overrides);
  if (!route) return context.next();

  const method = context.request.method.toUpperCase();
  const headers = new Headers(context.request.headers);
  headers.delete("host");
  const init: RequestInit = {
    method,
    headers,
    redirect: "manual",
  };
  if (method !== "GET" && method !== "HEAD") {
    init.body = context.request.body;
  }

  let upstream: Response;
  try {
    upstream = await fetch(upstreamUrlFor(url.pathname, url.search, route), init);
  } catch {
    return context.next();
  }

  const responseHeaders = new Headers(upstream.headers);
  if (url.pathname.endsWith("/.well-known/mcp")) {
    // A child site's extensionless MCP card may be served as
    // application/octet-stream (Pages ignores _headers Content-Type); the
    // discovery contract expects JSON.
    responseHeaders.set("content-type", "application/json");
  }
  const location = responseHeaders.get("location");
  if (location) {
    try {
      const target = new URL(location, route.origin);
      let targetPath = target.pathname;
      if (
        route.origin.endsWith(".pages.dev") &&
        targetPath !== route.prefix &&
        !targetPath.startsWith(`${route.prefix}/`)
      ) {
        targetPath = `${route.prefix}${targetPath.startsWith("/") ? targetPath : `/${targetPath}`}`;
      }
      responseHeaders.set(
        "location",
        `${targetPath}${target.search}${target.hash}`,
      );
    } catch {
      // Leave an unparseable Location untouched.
    }
  }
  return new Response(upstream.body, {
    status: upstream.status,
    statusText: upstream.statusText,
    headers: responseHeaders,
  });
}
