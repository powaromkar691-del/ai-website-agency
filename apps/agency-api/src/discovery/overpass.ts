import { isIP } from "node:net";
import { z } from "zod";
import type { AgencyDatabase } from "../database.js";
import { env } from "../env.js";

const categoryFilters = {
  restaurant: '["amenity"~"^(restaurant|cafe|fast_food)$"]',
  retail: '["shop"]',
  salon: '["shop"~"^(hairdresser|beauty)$"]',
  professional: '["office"]',
  hospitality: '["tourism"~"^(hotel|guest_house|hostel)$"]',
  education: '["amenity"~"^(school|college|university)$"]',
  services: '["craft"]',
} as const;

export const discoverySearchSchema = z.object({
  country: z.string().trim().min(2).max(100),
  region: z.string().trim().max(100).optional(),
  city: z.string().trim().min(2).max(100),
  category: z.enum(Object.keys(categoryFilters) as [keyof typeof categoryFilters, ...Array<keyof typeof categoryFilters>]),
  limit: z.number().int().min(1).max(50).default(25),
});

const overpassElementSchema = z.object({
  type: z.enum(["node", "way", "relation"]),
  id: z.number().int().positive(),
  lat: z.number().optional(),
  lon: z.number().optional(),
  center: z.object({ lat: z.number(), lon: z.number() }).optional(),
  tags: z.record(z.string(), z.string()).default({}),
});

const overpassResponseSchema = z.object({
  elements: z.array(overpassElementSchema).max(500),
});

const geocodingResponseSchema = z.array(z.object({
  boundingbox: z.tuple([z.string(), z.string(), z.string(), z.string()]),
}));

type DiscoveryInput = z.infer<typeof discoverySearchSchema>;
type LocationBounds = { south: number; west: number; north: number; east: number };
type DiscoveredBusiness = {
  id: string;
  name: string;
  category: string;
  city: string;
  websiteStatus: string;
};

export class DiscoverySourceError extends Error {
  constructor(
    readonly code: string,
    readonly httpStatus: number,
    readonly retryAfterSeconds?: number,
  ) {
    super(code);
    this.name = "DiscoverySourceError";
  }
}

const locationCache = new Map<string, { bounds: LocationBounds | null; expiresAt: number }>();
const locationCacheTtlMs = 24 * 60 * 60 * 1000;
const missingLocationCacheTtlMs = 60 * 60 * 1000;
const locationCacheLimit = 500;
let geocoderQueue = Promise.resolve();
let geocoderLastStartedAt = 0;

export async function resolveLocationBounds(
  input: DiscoveryInput,
  fetcher: typeof fetch = fetch,
): Promise<LocationBounds> {
  const cacheKey = [input.country, input.region ?? "", input.city]
    .map((value) => value.trim().toLocaleLowerCase())
    .join("|");
  const cached = locationCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    if (!cached.bounds) throw new DiscoverySourceError("LOCATION_NOT_FOUND", 400);
    return cached.bounds;
  }
  if (cached) locationCache.delete(cacheKey);

  const url = new URL(env.NOMINATIM_API_URL);
  url.searchParams.set("city", input.city);
  url.searchParams.set("country", input.country);
  if (input.region) url.searchParams.set("state", input.region);
  url.searchParams.set("format", "jsonv2");
  url.searchParams.set("addressdetails", "0");
  url.searchParams.set("limit", "1");

  let response: Response;
  try {
    await waitForGeocoderSlot();
    response = await fetcher(url, {
      headers: {
        accept: "application/json",
        "user-agent": "NorthstarStudio/1.0 (https://github.com/powaromkar691-del/ai-website-agency)",
      },
      signal: AbortSignal.timeout(10_000),
    });
  } catch (error) {
    const timedOut =
      error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError");
    throw new DiscoverySourceError(
      timedOut ? "GEOCODER_TIMEOUT" : "GEOCODER_UNAVAILABLE",
      503,
      30,
    );
  }

  if (response.status === 429) {
    throw new DiscoverySourceError(
      "GEOCODER_RATE_LIMITED",
      429,
      parseRetryAfter(response.headers.get("retry-after")) ?? 60,
    );
  }
  if (!response.ok) throw new DiscoverySourceError("GEOCODER_UNAVAILABLE", 503, 30);

  let body: string;
  try {
    body = await response.text();
  } catch (error) {
    const timedOut =
      error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError");
    throw new DiscoverySourceError(
      timedOut ? "GEOCODER_TIMEOUT" : "GEOCODER_UNAVAILABLE",
      503,
      30,
    );
  }
  if (body.length > 100_000) {
    throw new DiscoverySourceError("GEOCODER_INVALID_RESPONSE", 502);
  }

  let json: unknown;
  try {
    json = JSON.parse(body);
  } catch {
    throw new DiscoverySourceError("GEOCODER_INVALID_RESPONSE", 502);
  }
  const parsed = geocodingResponseSchema.safeParse(json);
  if (!parsed.success) throw new DiscoverySourceError("GEOCODER_INVALID_RESPONSE", 502);
  const result = parsed.data[0];
  if (!result) {
    cacheLocation(cacheKey, null, missingLocationCacheTtlMs);
    throw new DiscoverySourceError("LOCATION_NOT_FOUND", 400);
  }

  const [south, north, west, east] = result.boundingbox.map(Number);
  if (
    ![south, north, west, east].every(Number.isFinite) ||
    south < -90 || north > 90 || west < -180 || east > 180 ||
    south >= north || west >= east
  ) {
    throw new DiscoverySourceError("GEOCODER_INVALID_RESPONSE", 502);
  }

  const bounds = { south, west, north, east };
  cacheLocation(cacheKey, bounds, locationCacheTtlMs);
  return bounds;
}

function cacheLocation(cacheKey: string, bounds: LocationBounds | null, ttlMs: number) {
  if (locationCache.size >= locationCacheLimit) {
    const oldestKey = locationCache.keys().next().value;
    if (oldestKey) locationCache.delete(oldestKey);
  }
  locationCache.set(cacheKey, { bounds, expiresAt: Date.now() + ttlMs });
}

async function waitForGeocoderSlot() {
  const previous = geocoderQueue;
  let release = () => {};
  geocoderQueue = new Promise<void>((resolve) => {
    release = resolve;
  });
  await previous;
  try {
    const delay = Math.max(0, geocoderLastStartedAt + 1000 - Date.now());
    if (delay > 0) await new Promise<void>((resolve) => setTimeout(resolve, delay));
    geocoderLastStartedAt = Date.now();
  } finally {
    release();
  }
}

export async function fetchOverpassElements(
  input: DiscoveryInput,
  bounds: LocationBounds,
  fetcher: typeof fetch = fetch,
  endpoints: readonly string[] = [env.OVERPASS_API_URL, env.OVERPASS_FALLBACK_API_URL],
) {
  const uniqueEndpoints = [...new Set(endpoints)];
  let lastError: DiscoverySourceError | undefined;

  for (const endpoint of uniqueEndpoints) {
    try {
      const response = await fetcher(endpoint, {
        method: "POST",
        headers: {
          "content-type": "application/x-www-form-urlencoded",
          "user-agent": "NorthstarStudio/1.0 business-discovery",
        },
        body: new URLSearchParams({ data: buildOverpassQuery(input, bounds) }),
        signal: AbortSignal.timeout(25_000),
      });

      if (response.status === 429) {
        throw new DiscoverySourceError(
          "OVERPASS_RATE_LIMITED",
          429,
          parseRetryAfter(response.headers.get("retry-after")),
        );
      }
      if (!response.ok) {
        const timedOut = response.status === 408 || response.status === 504;
        lastError = new DiscoverySourceError(
          timedOut ? "OVERPASS_TIMEOUT" : "OVERPASS_UNAVAILABLE",
          503,
          timedOut ? 30 : undefined,
        );
        continue;
      }

      const body = await response.text();
      if (body.length > 2_000_000) {
        throw new DiscoverySourceError("OVERPASS_RESPONSE_TOO_LARGE", 502);
      }

      let json: unknown;
      try {
        json = JSON.parse(body);
      } catch {
        const isJson = response.headers.get("content-type")?.toLowerCase().includes("json");
        lastError = new DiscoverySourceError(
          isJson ? "OVERPASS_INVALID_RESPONSE" : "OVERPASS_UNAVAILABLE",
          isJson ? 502 : 503,
          isJson ? undefined : 30,
        );
        continue;
      }
      const parsedResponse = overpassResponseSchema.safeParse(json);
      if (!parsedResponse.success) {
        lastError = new DiscoverySourceError("OVERPASS_INVALID_RESPONSE", 502);
        continue;
      }

      return parsedResponse.data.elements;
    } catch (error) {
      if (error instanceof DiscoverySourceError) {
        if (error.httpStatus === 429 || error.code === "OVERPASS_RESPONSE_TOO_LARGE") {
          throw error;
        }
        lastError = error;
      } else {
        const timedOut =
          error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError");
        lastError = new DiscoverySourceError(
          timedOut ? "OVERPASS_TIMEOUT" : "OVERPASS_UNAVAILABLE",
          503,
          30,
        );
      }
    }
  }

  throw lastError ?? new DiscoverySourceError("OVERPASS_UNAVAILABLE", 503, 30);
}

export function buildOverpassQuery(input: DiscoveryInput, bounds: LocationBounds) {
  return [
    `[out:json][timeout:20][bbox:${bounds.south},${bounds.west},${bounds.north},${bounds.east}];`,
    `nwr["name"]${categoryFilters[input.category]};`,
    `out center tags ${input.limit};`,
  ].join("\n");
}

export async function discoverBusinesses(
  database: AgencyDatabase,
  workspaceId: string,
  input: DiscoveryInput,
  fetcher: typeof fetch = fetch,
) {
  const workflow = await database.workflowExecution.create({
    data: {
      workspaceId,
      workflow: "business-discovery",
      status: "RUNNING",
      input: {
        country: input.country,
        region: input.region ?? null,
        city: input.city,
        category: input.category,
        limit: input.limit,
        source: "openstreetmap-overpass",
      },
      startedAt: new Date(),
    },
  });

  try {
    const bounds = await resolveLocationBounds(input, fetcher);
    const overpassElements = await fetchOverpassElements(input, bounds, fetcher);
    const eligibleElements = overpassElements.filter(
      (element) => element.tags.name?.trim(),
    );
    const persisted = await database.$transaction(async (transaction) => {
      let discoveredCount = 0;
      let duplicateCount = 0;
      const businesses: DiscoveredBusiness[] = [];

      for (const element of eligibleElements) {
        const tags = element.tags;
        const name = tags.name.trim().slice(0, 180);
        const city = (tags["addr:city"] ?? input.city).trim().slice(0, 100);
        const region = (tags["addr:state"] ?? tags["addr:province"] ?? input.region)?.trim().slice(0, 100);
        const website = safePublicWebsite(tags.website ?? tags["contact:website"]);
        const normalizedName = name.toLocaleLowerCase().replace(/\s+/g, " ");
        const businessKey = {
          workspaceId_normalizedName_city_country: {
            workspaceId,
            normalizedName,
            city,
            country: input.country,
          },
        };
        const existingBusiness = await transaction.business.findUnique({ where: businessKey });
        const business = await transaction.business.upsert({
          where: businessKey,
          create: {
            workspaceId,
            name,
            normalizedName,
            category: input.category,
            city,
            region,
            country: input.country,
            officialWebsite: website ?? undefined,
            websiteStatus: website ? "WEBSITE_LIKELY" : "WEBSITE_STATUS_UNCERTAIN",
          },
          update: {
            name,
            category: input.category,
            region: region ?? undefined,
            officialWebsite: website ?? undefined,
          },
        });

        const sourceKey = {
          workspaceId_provider_sourceRecordId: {
            workspaceId,
            provider: "openstreetmap",
            sourceRecordId: `${element.type}/${element.id}`,
          },
        };
        const existingSource = await transaction.businessSource.findUnique({ where: sourceKey });
        if (existingSource) {
          duplicateCount += 1;
        } else {
          await transaction.businessSource.create({
            data: {
              workspaceId,
              businessId: business.id,
              provider: "openstreetmap",
              sourceRecordId: `${element.type}/${element.id}`,
              sourceUrl: `https://www.openstreetmap.org/${element.type}/${element.id}`,
              metadata: {
                category: input.category,
                sourceUpdatedAt: tags["check_date"] ?? null,
              },
            },
          });
        }

        if (!existingBusiness) discoveredCount += 1;
        else duplicateCount += 1;

        const latitude = element.lat ?? element.center?.lat;
        const longitude = element.lon ?? element.center?.lon;
        if (
          latitude !== undefined &&
          longitude !== undefined &&
          latitude >= -90 &&
          latitude <= 90 &&
          longitude >= -180 &&
          longitude <= 180
        ) {
          await transaction.businessLocation.createMany({
            data: [{
              businessId: business.id,
              address: [tags["addr:housenumber"], tags["addr:street"]].filter(Boolean).join(" ") || null,
              region,
              city,
              country: input.country,
              latitude,
              longitude,
            }],
            skipDuplicates: true,
          });
        }

        businesses.push({
          id: business.id,
          name: business.name,
          category: business.category,
          city: business.city,
          websiteStatus: business.websiteStatus,
        });
      }

      const leadsCreatedCount = await transaction.lead.createMany({
        data: businesses.map((business) => ({
          workspaceId,
          businessId: business.id,
        })),
        skipDuplicates: true,
      });

      return {
        discoveredCount,
        duplicateCount,
        leadsCreatedCount: leadsCreatedCount.count,
        businesses,
      };
    });

    await database.workflowExecution.update({
      where: { id: workflow.id },
      data: {
        status: "SUCCEEDED",
        output: {
          discoveredCount: persisted.discoveredCount,
          duplicateCount: persisted.duplicateCount,
          leadsCreatedCount: persisted.leadsCreatedCount,
          resultCount: persisted.businesses.length,
        },
        completedAt: new Date(),
      },
    });

    return {
      workflowId: workflow.id,
      source: "openstreetmap",
      ...persisted,
    };
  } catch (error) {
    await database.workflowExecution.update({
      where: { id: workflow.id },
      data: {
        status: "FAILED",
        error: error instanceof DiscoverySourceError ? error.code : "DISCOVERY_SOURCE_ERROR",
        completedAt: new Date(),
      },
    });
    throw error;
  }
}

export function safePublicWebsite(value: string | undefined) {
  if (!value) return null;
  try {
    const url = new URL(value.startsWith("www.") ? `https://${value}` : value);
    if (
      !["http:", "https:"].includes(url.protocol) ||
      url.username ||
      url.password ||
      (url.port && !["80", "443"].includes(url.port)) ||
      isPrivateHost(url.hostname)
    ) {
      return null;
    }
    return url.toString();
  } catch {
    return null;
  }
}

function isPrivateHost(hostname: string) {
  const host = hostname.replace(/^\[|\]$/g, "").toLowerCase();
  if (host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local")) return true;

  if (isIP(host) === 4) {
    const [first, second] = host.split(".").map(Number);
    return (
      first === 0 ||
      first === 10 ||
      first === 127 ||
      (first === 169 && second === 254) ||
      (first === 172 && second >= 16 && second <= 31) ||
      (first === 192 && second === 168) ||
      first >= 224
    );
  }

  if (isIP(host) === 6) {
    return (
      host === "::" ||
      host === "::1" ||
      host.startsWith("fc") ||
      host.startsWith("fd") ||
      host.startsWith("fe80:") ||
      host.startsWith("::ffff:127.")
    );
  }

  return false;
}

function parseRetryAfter(value: string | null) {
  if (!value) return undefined;
  const seconds = Number(value);
  if (Number.isFinite(seconds) && seconds >= 0) return Math.ceil(seconds);
  const timestamp = Date.parse(value);
  return Number.isNaN(timestamp) ? undefined : Math.max(0, Math.ceil((timestamp - Date.now()) / 1000));
}
