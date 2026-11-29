import { readFile } from "node:fs/promises";

export const LEGACY_ROUTE_INVENTORIES = [
  "tests/fixtures/legacy-routes.txt",
  "tests/fixtures/live-legacy-routes.txt",
];

export async function readLegacyRoutes() {
  const routeLists = await Promise.all(LEGACY_ROUTE_INVENTORIES.map((file) => readFile(file, "utf8")));
  return [...new Set(routeLists.flatMap((contents) => contents.trim().split("\n").filter(Boolean)))];
}
