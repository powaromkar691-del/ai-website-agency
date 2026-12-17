import { setTimeout as delay } from "node:timers/promises";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { getPrisma } from "@agency/database";
import { DiscoveryQuerySchema } from "@agency/shared";
import { requireUser } from "./auth.js";

const OVERPASS_URL = "https://overpass-api.de/api/interpreter";
const NOMINATIM_URL = "https://nominatim.openstreetmap.org/search";
const CACHE_TTL_MS = 15 * 60 * 1000;
const cache = new Map<string, { expiresAt: number; value: unknown }>();
const categoryFilters: Record<string, { key: string; value?: string }> = {
  restaurant: { key: "amenity", value: "restaurant" },
  restaurants: { key: "amenity", value: "restaurant" },
  cafe: { key: "amenity", value: "cafe" },
  cafes: { key: "amenity", value: "cafe" },
  salon: { key: "shop", value: "hairdresser" },
  clinic: { key: "amenity", value: "clinic" },
  retail: { key: "shop" },
  hotel: { key: "tourism", value: "hotel" },
  professional: { key: "office" },
};

const OSMElementSchema = z.object({
  type: z.enum(["node", "way", "relation"]),
  id: z.number().int().positive(),
  lat: z.number().finite().optional(),
  lon: z.number().finite().optional(),
  center: z.object({ lat: z.number().finite(), lon: z.number().finite() }).optional(),
  tags: z.record(z.string(), z.string()).optional(),
});
const OverpassResponseSchema = z.object({ elements: z.array(OSMElementSchema) });
const GeocodeResultSchema = z.object({
  place_id: z.number().int().positive(),
  display_name: z.string().min(1),
  boundingbox: z.array(z.string()).length(4),
});

export type DiscoveredBusiness = {
  sourceId: string;
  sourceUrl: string;
  name: string;
  category: string;
  phone: string | null;
  email: string | null;
  website: string | null;
  websiteStatus: "WEBSITE_LIKELY" | "WEBSITE_STATUS_UNCERTAIN";
  address: string | null;
  city: string;
  countryCode: string;
  latitude: number;
  longitude: number;
};

type BoundingBox = { south: number; west: number; north: number; east: number };
export type OpenStreetMapElement = z.infer<typeof OSMElementSchema>;
let nominatimQueue = Promise.resolve();
let overpassQueue = Promise.resolve();
let lastNominatimAt = 0;
let lastOverpassAt = 0;

function getCached<T>(key: string): T | undefined {
  const entry = cache.get(key);
  if (!entry || entry.expiresAt <= Date.now()) {
    cache.delete(key);
    return undefined;
  }
  return entry.value as T;
}

function setCached(key: string, value: unknown): void {
  if (cache.size > 500) {
    for (const [cacheKey, entry] of cache) {
      if (entry.expiresAt <= Date.now()) cache.delete(cacheKey);
    }
    if (cache.size > 500) cache.delete(cache.keys().next().value as string);
  }
  cache.set(key, { value, expiresAt: Date.now() + CACHE_TTL_MS });
}

export function getCategoryFilter(category: string): { key: string; value?: string } | null {
  return categoryFilters[category.trim().toLowerCase()] ?? null;
}

export function buildOverpassQuery(category: string, box: BoundingBox): string {
  const filter = getCategoryFilter(category);
  if (!filter) {
    throw new Error("Unsupported business category.");
  }
  const bounds = [box.south, box.west, box.north, box.east];
  if (
    !bounds.every(Number.isFinite) ||
    box.south < -90 ||
    box.north > 90 ||
    box.west < -180 ||
    box.east > 180 ||
    box.south >= box.north ||
    box.west >= box.east
  ) {
    throw new Error("Invalid geographic bounds.");
  }
  const tagFilter = filter.value
    ? `["${filter.key}"="${filter.value}"]`
    : `["${filter.key}"]`;
  const bbox = `${box.south},${box.west},${box.north},${box.east}`;
  return `[out:json][timeout:25];(node${tagFilter}(${bbox});way${tagFilter}(${bbox});relation${tagFilter}(${bbox}););out center tags;`;
}

function sanitizeWebsite(value?: string): string | null {
  if (!value || value.length > 2048) return null;
  const candidate = /^[a-z][a-z\d+.-]*:\/\//i.test(value) ? value : `https://${value}`;
  const parsed = z.string().url().safeParse(candidate);
  if (!parsed.success) return null;
  try {
    const url = new URL(parsed.data);
    if (!["http:", "https:"].includes(url.protocol) || url.username || url.password) return null;
    return url.toString();
  } catch {
    return null;
  }
}

export function mapOSMElement(
  element: OpenStreetMapElement,
  category: string,
  city: string,
  countryCode: string,
): DiscoveredBusiness | null {
  const tags = element.tags ?? {};
  const name = tags.name?.trim();
  const latitude = element.lat ?? element.center?.lat;
  const longitude = element.lon ?? element.center?.lon;
  if (!name || latitude === undefined || longitude === undefined) return null;
  if (latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180) return null;
  const website = sanitizeWebsite(tags.website);
  const street = [tags["addr:housenumber"], tags["addr:street"]].filter(Boolean).join(" ");
  const email = z.string().email().safeParse(tags.email?.trim()).success
    ? tags.email!.trim()
    : null;

  return {
    sourceId: `${element.type}/${element.id}`,
    sourceUrl: `https://www.openstreetmap.org/${element.type}/${element.id}`,
    name: name.slice(0, 200),
    category,
    phone: tags.phone?.trim().slice(0, 80) || null,
    email,
    website,
    websiteStatus: website ? "WEBSITE_LIKELY" : "WEBSITE_STATUS_UNCERTAIN",
    address: street || null,
    city,
    countryCode,
    latitude,
    longitude,
  };
}

function enqueueRequest(
  queue: Promise<void>,
  waitFrom: () => number,
  updateLastRequest: (time: number) => void,
  minimumIntervalMs: number,
  send: () => Promise<Response>,
): Promise<Response> {
  const request = queue.then(async () => {
    const waitMs = minimumIntervalMs - (Date.now() - waitFrom());
    if (waitMs > 0) await delay(waitMs);
    updateLastRequest(Date.now());
    return send();
  });
  const ignoredFailure = request.then(() => undefined, () => undefined);
  if (minimumIntervalMs === 1100) nominatimQueue = ignoredFailure;
  else overpassQueue = ignoredFailure;
  return request;
}

async function fetchGeocode(city: string, countryCode: string): Promise<BoundingBox> {
  const cacheKey = `geocode:${countryCode}:${city.toLowerCase()}`;
  const cached = getCached<BoundingBox>(cacheKey);
  if (cached) return cached;

  const url = new URL(NOMINATIM_URL);
  url.searchParams.set("city", city);
  url.searchParams.set("countrycodes", countryCode.toLowerCase());
  url.searchParams.set("format", "jsonv2");
  url.searchParams.set("limit", "1");
  const response = await enqueueRequest(
    nominatimQueue,
    () => lastNominatimAt,
    (time) => { lastNominatimAt = time; },
    1100,
    () => fetch(url, {
      headers: { "user-agent": "AgencyOS/0.1 (+https://github.com/powaromkar691-del/ai-website-agency)" },
      signal: AbortSignal.timeout(20_000),
    }),
  );
  if (!response.ok) throw new Error(`Geocoding provider returned HTTP ${response.status}.`);
  const payload = z.array(GeocodeResultSchema).parse(await response.json());
  if (payload.length === 0) throw new Error("The city was not found in the selected country.");
  const [south, north, west, east] = payload[0].boundingbox.map(Number);
  const box = { south, west, north, east };
  buildOverpassQuery("restaurant", box);
  setCached(cacheKey, box);
  return box;
}

async function fetchOpenStreetMapBusinesses(
  category: string,
  box: BoundingBox,
  city: string,
  countryCode: string,
  limit: number,
): Promise<DiscoveredBusiness[]> {
  const query = buildOverpassQuery(category, box);
  const cacheKey = `overpass:${countryCode}:${city.toLowerCase()}:${query}`;
  const cached = getCached<DiscoveredBusiness[]>(cacheKey);
  if (cached) return cached.slice(0, limit);

  const response = await enqueueRequest(
    overpassQueue,
    () => lastOverpassAt,
    (time) => { lastOverpassAt = time; },
    5000,
    () => fetch(OVERPASS_URL, {
      method: "POST",
      headers: {
        "content-type": "application/x-www-form-urlencoded",
        "user-agent": "AgencyOS/0.1 (+https://github.com/powaromkar691-del/ai-website-agency)",
      },
      body: new URLSearchParams({ data: query }),
      signal: AbortSignal.timeout(30_000),
    }),
  );
  if (!response.ok) throw new Error(`OpenStreetMap provider returned HTTP ${response.status}.`);
  const payload = OverpassResponseSchema.parse(await response.json());
  const results = payload.elements
    .map((element) => mapOSMElement(element, category, city, countryCode))
    .filter((business): business is DiscoveredBusiness => business !== null);
  setCached(cacheKey, results);
  return results.slice(0, limit);
}

export async function searchOpenStreetMapBusinesses(
  query: z.infer<typeof DiscoveryQuerySchema>,
): Promise<DiscoveredBusiness[]> {
  const box = await fetchGeocode(query.city, query.countryCode);
  return fetchOpenStreetMapBusinesses(query.category, box, query.city, query.countryCode, query.limit);
}

export async function registerDiscoveryRoutes(app: FastifyInstance): Promise<void> {
  app.post(
    "/api/v1/discovery/search",
    { config: { rateLimit: { max: 3, timeWindow: "1 minute" } } },
    async (request, reply) => {
      const user = await requireUser(request, reply);
      if (!user) return;

      const parsed = DiscoveryQuerySchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.code(400).send({ error: "Provide a valid city, country code, business category, and result limit." });
      }
      if (!getCategoryFilter(parsed.data.category)) {
        return reply.code(400).send({ error: "That business category is not supported by the current OpenStreetMap adapter." });
      }

      let discovered: DiscoveredBusiness[];
      try {
        discovered = await searchOpenStreetMapBusinesses(parsed.data);
      } catch (error) {
        request.log.warn({ err: error }, "OpenStreetMap discovery request failed");
        return reply.code(502).send({ error: "OpenStreetMap discovery is temporarily unavailable; no results were saved." });
      }

      const prisma = getPrisma();
      const saved = await prisma.$transaction(async (transaction) => {
        const businesses = [];
        for (const result of discovered) {
          const record = await transaction.businessSource.upsert({
            where: {
              workspaceId_source_sourceId: {
                workspaceId: user.workspaceId,
                source: "OPENSTREETMAP",
                sourceId: result.sourceId,
              },
            },
            update: { observedAt: new Date() },
            create: {
              workspaceId: user.workspaceId,
              source: "OPENSTREETMAP",
              sourceId: result.sourceId,
              sourceUrl: result.sourceUrl,
              business: {
                create: {
                  workspaceId: user.workspaceId,
                  name: result.name,
                  category: result.category,
                  phone: result.phone,
                  email: result.email,
                  website: result.website,
                  websiteStatus: result.websiteStatus,
                  location: {
                    create: {
                      address: result.address,
                      city: result.city,
                      country: result.countryCode,
                      countryCode: result.countryCode,
                      latitude: result.latitude,
                      longitude: result.longitude,
                    },
                  },
                },
              },
            },
            include: { business: true },
          });
          businesses.push({
            id: record.business.id,
            name: record.business.name,
            category: record.business.category,
            website: record.business.website,
            websiteStatus: record.business.websiteStatus,
            city: result.city,
            countryCode: result.countryCode,
            sourceUrl: result.sourceUrl,
          });
        }

        await transaction.auditLog.create({
          data: {
            workspaceId: user.workspaceId,
            actorId: user.id,
            action: "BUSINESS_DISCOVERY_SEARCH",
            targetType: "Business",
            metadata: {
              source: "OPENSTREETMAP",
              city: parsed.data.city,
              countryCode: parsed.data.countryCode,
              category: parsed.data.category,
              resultCount: businesses.length,
            },
          },
        });
        return businesses;
      });

      return reply.send({ source: "OpenStreetMap", resultCount: saved.length, businesses: saved });
    },
  );
}
