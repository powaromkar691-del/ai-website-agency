import { describe, expect, it } from "vitest";
import {
  buildOverpassQuery,
  discoverySearchSchema,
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

  it("escapes location input and uses a fixed category filter", () => {
    const input = discoverySearchSchema.parse({
      country: "Canada",
      region: "Ontario",
      city: 'Toronto"; out;',
      category: "restaurant",
    });
    const query = buildOverpassQuery(input);

    expect(query).toContain('["amenity"~"^(restaurant|cafe|fast_food)$"]');
    expect(query).toContain('["name"="Toronto\\"; out;"]');
    expect(query).not.toContain('area.city);\\nnwr');
  });

  it("accepts only safe public HTTP(S) business website links", () => {
    expect(safePublicWebsite("https://example.com")).toBe("https://example.com/");
    expect(safePublicWebsite("javascript:alert(1)")).toBeNull();
    expect(safePublicWebsite("http://127.0.0.1/admin")).toBeNull();
    expect(safePublicWebsite("http://[::1]/")).toBeNull();
    expect(safePublicWebsite("http://example.com:8080/")).toBeNull();
  });
});
