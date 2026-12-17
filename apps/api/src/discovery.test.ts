import { describe, expect, it } from "vitest";
import { buildOverpassQuery, getCategoryFilter, mapOSMElement } from "./discovery.js";

describe("OpenStreetMap discovery", () => {
  it("only generates queries for supported category filters", () => {
    expect(getCategoryFilter(" RESTAURANT ")).toEqual({ key: "amenity", value: "restaurant" });
    expect(getCategoryFilter("made-up-category")).toBeNull();
    expect(buildOverpassQuery("retail", { south: 18, west: 73, north: 19, east: 74 }))
      .toContain('node["shop"](18,73,19,74)');
    expect(() => buildOverpassQuery("made-up-category", { south: 18, west: 73, north: 19, east: 74 }))
      .toThrow("Unsupported business category.");
  });

  it("keeps a missing website uncertain rather than claiming absence", () => {
    const business = mapOSMElement(
      { type: "node", id: 12, lat: 18.5, lon: 73.8, tags: { name: "Sample Cafe", email: "not-an-email" } },
      "cafe",
      "Pune",
      "IN",
    );

    expect(business).toMatchObject({
      name: "Sample Cafe",
      email: null,
      website: null,
      websiteStatus: "WEBSITE_STATUS_UNCERTAIN",
    });
  });

  it("does not treat a listing website as verified or accept unsafe protocols", () => {
    const listing = mapOSMElement(
      { type: "way", id: 13, center: { lat: 18.5, lon: 73.8 }, tags: { name: "Sample Clinic", website: "example.com" } },
      "clinic",
      "Pune",
      "IN",
    );
    const unsafe = mapOSMElement(
      { type: "node", id: 14, lat: 18.5, lon: 73.8, tags: { name: "Another Clinic", website: "javascript:alert(1)" } },
      "clinic",
      "Pune",
      "IN",
    );

    expect(listing).toMatchObject({ website: "https://example.com/", websiteStatus: "WEBSITE_LIKELY" });
    expect(unsafe).toMatchObject({ website: null, websiteStatus: "WEBSITE_STATUS_UNCERTAIN" });
  });

  it("rejects malformed or out-of-range map bounds", () => {
    expect(() => buildOverpassQuery("cafe", { south: 10, west: 20, north: 10, east: 30 }))
      .toThrow("Invalid geographic bounds.");
  });
});