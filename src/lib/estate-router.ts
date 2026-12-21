export const DEFAULT_ESTATE_ORIGIN = "https://oimlsmart.github.io";

export const ESTATE_PREFIXES = [
  "/vocab",
  "/recs",
  "/studio",
  "/smi",
  "/cnml",
  "/certificates",
  "/publications",
  "/resolutions",
  "/concepts-management",
  "/specs",
  "/sst",
  "/branding",
  "/bulletin-data",
] as const;

export type EstatePrefix = (typeof ESTATE_PREFIXES)[number];

export interface EstateRoute {
  prefix: EstatePrefix;
  origin: string;
}

export function parseRouteOrigins(value: unknown): Record<string, string> {
  let raw: unknown = value;
  if (typeof value === "string") {
    try {
      raw = JSON.parse(value);
    } catch {
      return {};
    }
  }
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const out: Record<string, string> = {};
  for (const [key, entry] of Object.entries(raw as Record<string, unknown>)) {
    if (typeof entry !== "string") continue;
    const prefix = key.startsWith("/") ? key : `/${key}`;
    try {
      const parsed = new URL(entry);
      if (parsed.protocol === "https:" || parsed.protocol === "http:") {
        out[prefix] = entry.replace(/\/+$/, "");
      }
    } catch {
      // Ignore an invalid origin entry.
    }
  }
  return out;
}

export function prefixForPath(pathname: string): EstatePrefix | null {
  const first = pathname.split("/").filter(Boolean)[0];
  if (!first) return null;
  const candidate = `/${first}`;
  return (ESTATE_PREFIXES as readonly string[]).includes(candidate)
    ? (candidate as EstatePrefix)
    : null;
}

export function resolveEstateRoute(
  pathname: string,
  overrides: Record<string, string> = {},
): EstateRoute | null {
  const prefix = prefixForPath(pathname);
  if (!prefix) return null;
  return { prefix, origin: overrides[prefix] ?? DEFAULT_ESTATE_ORIGIN };
}

export function upstreamUrlFor(
  pathname: string,
  search: string,
  route: EstateRoute,
): string {
  let upstreamPath = pathname;
  if (route.origin.endsWith(".pages.dev")) {
    const rest = pathname.slice(route.prefix.length);
    upstreamPath = rest.startsWith("/") ? rest : `/${rest}`;
  }
  return new URL(`${upstreamPath}${search}`, route.origin).toString();
}
