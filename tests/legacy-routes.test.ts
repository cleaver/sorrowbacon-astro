import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const legacyRoutes = readFileSync("tests/fixtures/legacy-routes.txt", "utf8")
  .trim()
  .split("\n");
const liveRoutes = readFileSync("tests/fixtures/live-legacy-routes.txt", "utf8")
  .trim()
  .split("\n");

describe("legacy URL inventory", () => {
  it("records the 40 paths prerendered by the old Next.js build", () => {
    expect(legacyRoutes).toHaveLength(40);
    expect(new Set(legacyRoutes).size).toBe(legacyRoutes.length);
    expect(legacyRoutes).toContain("/");
    expect(legacyRoutes).toContain("/comic/dollars-store");
    expect(legacyRoutes).toContain("/tags/mr.-bun");
    expect(legacyRoutes).toContain("/archive/2");
  });

  it("records published comic, tag, and archive URLs from the live site", () => {
    expect(liveRoutes).toHaveLength(349);
    expect(liveRoutes).toContain("/comic/flop");
    expect(liveRoutes).toContain("/comic/mooncake");
    expect(liveRoutes).toContain("/tags/sweet-onion");
    expect(liveRoutes).toContain("/archive/14");
  });
});
