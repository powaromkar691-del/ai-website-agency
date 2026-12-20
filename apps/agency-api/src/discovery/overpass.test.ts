import { describe, expect, it } from "vitest";
import {
  buildOverpassQuery,
  discoverySearchSchema,
  fetchOverpassElements,
  resolveLocationBounds,
  safePublicWebsite,
} from "./overpass.js";

describe("OpenStreetMap discovery input", () => {
  it("limits searches to supported categories and bounded result batches", () => {
    expect(
      discoverySearchSchema.safeParse({
        country: "Canada",
        city: "Toronto",
        category: "restaurant",
        limit: 50,
      }).success,
    ).toBe(true);
    expect(
      discoverySearchSchema.safeParse({
        country: "Canada",
        city: 'Toronto"; nwr; out;',
        category: "all",
        limit: 500,
      }).success,
    ).toBe(false);
  });

  describe("OpenStreetMap discovery requests", () => {
    const input = discoverySearchSchema.parse({
      country: "Canada",
      city: "Toronto",
      category: "restaurant",
      limit: 1,
    });

    it("parses the geocoder's bounded city location", async () => {
      const location = discoverySearchSchema.parse({
        country: "Canada",
        city: "Northstar bounded test city",
        category: "restaurant",
      });
      const fetcher: typeof fetch = async () => new Response(JSON.stringify([{
        boundingbox: ["43.5", "43.9", "-79.7", "-79.1"],
      }]), {
        headers: { "content-type": "application/json" },
      });

      await expect(resolveLocationBounds(location, fetcher)).resolves.toEqual({
        south: 43.5,
        west: -79.7,
        north: 43.9,
        east: -79.1,
      });
    });

    it("rejects cities that do not resolve", async () => {
      const location = discoverySearchSchema.parse({
        country: "Canada",
        city: "Northstar test city",
        category: "restaurant",
      });
      const fetcher: typeof fetch = async () => new Response("[]", {
        headers: { "content-type": "application/json" },
      });

      await expect(resolveLocationBounds(location, fetcher)).rejects.toMatchObject({
        code: "LOCATION_NOT_FOUND",
        httpStatus: 400,
      });
    });

    it("uses the fallback endpoint after a primary timeout", async () => {
      const requestedEndpoints: string[] = [];
      const fetcher: typeof fetch = async (inputUrl) => {
        requestedEndpoints.push(String(inputUrl));
        if (requestedEndpoints.length === 1) {
          return new Response("upstream timeout", { status: 504 });
        }
        return new Response(JSON.stringify({ elements: [] }), {
          headers: { "content-type": "application/json" },
        });
      };

      await expect(
        fetchOverpassElements(input, {
          south: 43.5,
          west: -79.7,
          north: 43.9,
          east: -79.1,
        }, fetcher, ["https://primary.example/interpreter", "https://fallback.example/interpreter"]),
      ).resolves.toEqual([]);
      expect(requestedEndpoints).toEqual([
        "https://primary.example/interpreter",
        "https://fallback.example/interpreter",
      ]);
    });

    it("returns a retryable source error instead of leaking timeout errors as internal failures", async () => {
      const fetcher: typeof fetch = async () => {
        throw Object.assign(new Error("request timed out"), { name: "TimeoutError" });
      };

      await expect(
        fetchOverpassElements(input, {
          south: 43.5,
          west: -79.7,
          north: 43.9,
          east: -79.1,
        }, fetcher, ["https://primary.example/interpreter"]),
      ).rejects.toMatchObject({
        code: "OVERPASS_TIMEOUT",
        httpStatus: 503,
        retryAfterSeconds: 30,
      });
    });

    it("does not fail over when the service rate-limits a request", async () => {
      const requestedEndpoints: string[] = [];
      const fetcher: typeof fetch = async (inputUrl) => {
        requestedEndpoints.push(String(inputUrl));
        return new Response("rate limited", {
          status: 429,
          headers: { "retry-after": "15" },
        });
      };

      await expect(
        fetchOverpassElements(input, {
          south: 43.5,
          west: -79.7,
          north: 43.9,
          east: -79.1,
        }, fetcher, ["https://primary.example/interpreter", "https://fallback.example/interpreter"]),
      ).rejects.toMatchObject({
        code: "OVERPASS_RATE_LIMITED",
        httpStatus: 429,
        retryAfterSeconds: 15,
      });
      expect(requestedEndpoints).toEqual(["https://primary.example/interpreter"]);
    });

    it("treats a non-JSON upstream error page as a service outage", async () => {
      const fetcher: typeof fetch = async () => new Response("<html>upstream unavailable</html>", {
        headers: { "content-type": "text/html" },
      });

      await expect(
        fetchOverpassElements(input, {
          south: 43.5,
          west: -79.7,
          north: 43.9,
          east: -79.1,
        }, fetcher, ["https://primary.example/interpreter"]),
      ).rejects.toMatchObject({
        code: "OVERPASS_UNAVAILABLE",
        httpStatus: 503,
      });
    });
  });

  it("uses bounded results and a fixed category filter", () => {
    const input = discoverySearchSchema.parse({
      country: "Canada",
      city: 'Toronto"; out;',
      category: "restaurant",
    });
    const query = buildOverpassQuery(input, {
      south: 43.5,
      west: -79.7,
      north: 43.9,
      east: -79.1,
    });

    expect(query).toContain('["amenity"~"^(restaurant|cafe|fast_food)$"]');
    expect(query).toContain("[bbox:43.5,-79.7,43.9,-79.1]");
    expect(query).not.toContain("Toronto");
  });

  it("accepts only safe public HTTP(S) business website links", () => {
    expect(safePublicWebsite("https://example.com")).toBe("https://example.com/");
    expect(safePublicWebsite("javascript:alert(1)")).toBeNull();
    expect(safePublicWebsite("http://127.0.0.1/admin")).toBeNull();
    expect(safePublicWebsite("http://[::1]/")).toBeNull();
    expect(safePublicWebsite("http://example.com:8080/")).toBeNull();
  });
});
