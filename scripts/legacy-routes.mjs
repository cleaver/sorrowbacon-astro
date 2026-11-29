import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { readLegacyRoutes } from "./legacy-route-inventory.mjs";

export async function writeLegacyRedirects(content) {
  const knownRoutes = new Set([
    "/", "/about", "/contact", "/links", "/newsletter",
    ...content.comics.map((comic) => `/comic/${comic.slug}`),
    ...content.tags.map((tag) => `/tags/${tag.slug}`),
    ...Array.from({ length: content.archivePageCount }, (_, index) => `/archive/${index + 1}`),
  ]);
  const legacyRoutes = await readLegacyRoutes();
  const legacyRedirects = JSON.parse(await readFile("src/data/legacy-redirects.json", "utf8"));
  const redirectBySource = new Map(legacyRedirects.map((redirect) => [redirect.from, redirect]));

  for (const route of legacyRoutes) {
    if (knownRoutes.has(route)) continue;
    const redirect = redirectBySource.get(route);
    if (!redirect) {
      throw new Error(`Legacy URL ${route} is missing from the static build. Restore its content or add an explicit redirect.`);
    }
    if (!knownRoutes.has(redirect.to)) {
      throw new Error(`Legacy URL ${route} redirects to a path that is not generated: ${redirect.to}.`);
    }
    if (![301, 302, 303, 307, 308].includes(redirect.status)) {
      throw new Error(`Legacy redirect for ${route} has an unsupported status code.`);
    }
  }

  for (const redirect of legacyRedirects) {
    if (knownRoutes.has(redirect.from)) {
      throw new Error(`Legacy redirect source ${redirect.from} conflicts with a generated route.`);
    }
    if (!knownRoutes.has(redirect.to)) {
      throw new Error(`Legacy redirect destination is not generated: ${redirect.to}.`);
    }
  }

  const redirectsPath = path.resolve("public/_redirects");
  await mkdir(path.dirname(redirectsPath), { recursive: true });
  const lines = legacyRedirects.map(({ from, to, status }) => `${from} ${to} ${status || 308}`);
  await writeFile(redirectsPath, `${lines.join("\n")}\n`);
}
