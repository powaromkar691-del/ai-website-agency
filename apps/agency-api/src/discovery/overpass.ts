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

type DiscoveryInput = z.infer<typeof discoverySearchSchema>;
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

export function buildOverpassQuery(input: DiscoveryInput) {
  const country = escapeOverpassValue(input.country);
  const city = escapeOverpassValue(input.city);
  const cityParent = input.region
    ? `area["name"="${escapeOverpassValue(input.region)}"]["boundary"="administrative"](area.country)->.region;\n`
    : "";
  const parent = input.region ? ".region" : ".country";

  return [
    "[out:json][timeout:20];",
    `area["name"="${country}"]["boundary"="administrative"]["admin_level"="2"]->.country;`,
    cityParent + `area["name"="${city}"]["boundary"="administrative"](area${parent})->.city;`,
    `nwr["name"]${categoryFilters[input.category]}(area.city);`,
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
    const response = await fetcher(env.OVERPASS_API_URL, {
      method: "POST",
      headers: {
        "content-type": "application/x-www-form-urlencoded",
        "user-agent": "NorthstarStudio/1.0 business-discovery",
      },
      body: new URLSearchParams({ data: buildOverpassQuery(input) }),
      signal: AbortSignal.timeout(25_000),
    });

    if (!response.ok) {
      const retryAfterSeconds = parseRetryAfter(response.headers.get("retry-after"));
      throw new DiscoverySourceError(
        response.status === 429 ? "OVERPASS_RATE_LIMITED" : "OVERPASS_UNAVAILABLE",
        response.status === 429 ? 429 : 503,
        retryAfterSeconds,
      );
    }

    const body = await response.text();
    if (body.length > 2_000_000) {
      throw new DiscoverySourceError("OVERPASS_RESPONSE_TOO_LARGE", 502);
    }

    let json: unknown;
    try {
      json = JSON.parse(body);
    } catch {
      throw new DiscoverySourceError("OVERPASS_INVALID_RESPONSE", 502);
    }
    const parsedResponse = overpassResponseSchema.safeParse(json);
    if (!parsedResponse.success) {
      throw new DiscoverySourceError("OVERPASS_INVALID_RESPONSE", 502);
    }

    const eligibleElements = parsedResponse.data.elements.filter(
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

      return { discoveredCount, duplicateCount, businesses };
    });

    await database.workflowExecution.update({
      where: { id: workflow.id },
      data: {
        status: "SUCCEEDED",
        output: {
          discoveredCount: persisted.discoveredCount,
          duplicateCount: persisted.duplicateCount,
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

function escapeOverpassValue(value: string) {
  return value.replace(/[\u0000-\u001f\u007f]/g, "").replace(/\\/g, "\\\\").replace(/"/g, '\\"');
}

function parseRetryAfter(value: string | null) {
  if (!value) return undefined;
  const seconds = Number(value);
  if (Number.isFinite(seconds) && seconds >= 0) return Math.ceil(seconds);
  const timestamp = Date.parse(value);
  return Number.isNaN(timestamp) ? undefined : Math.max(0, Math.ceil((timestamp - Date.now()) / 1000));
}
