import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { writeLegacyRedirects } from "./legacy-routes.mjs";
import { readLegacyRoutes } from "./legacy-route-inventory.mjs";
import { createResponsiveVariants } from "./image-variants.mjs";

const routeList = await readLegacyRoutes();
const mediaDirectory = path.resolve("public/media");
const fixtureImageFilename = "cms-fixture.png";
const fixtureImage = await createResponsiveVariants(
  fixtureImageFilename,
  await readFile(path.resolve("public/menu/home.png")),
);
const adjacentFixtureImageFilename = "cms-fixture-adjacent.png";
const adjacentFixtureImage = await createResponsiveVariants(
  adjacentFixtureImageFilename,
  await readFile(path.resolve("public/menu/next-arrow.png")),
);
const comicMedia = {
  id: 1,
  name: "fixture",
  url: `/media/${fixtureImageFilename}`,
  width: fixtureImage.width,
  height: fixtureImage.height,
  variants: fixtureImage.variants.map((variant) => ({
    url: `/media/${variant.filename}`,
    width: variant.width,
  })),
};
const adjacentComicMedia = {
  id: 3,
  name: "fixture-adjacent",
  url: `/media/${adjacentFixtureImageFilename}`,
  width: adjacentFixtureImage.width,
  height: adjacentFixtureImage.height,
  variants: adjacentFixtureImage.variants.map((variant) => ({
    url: `/media/${variant.filename}`,
    width: variant.width,
  })),
};
const comicSlugs = routeList.filter((route) => route.startsWith("/comic/")).map((route) => route.slice("/comic/".length));
const tagSlugs = routeList.filter((route) => route.startsWith("/tags/")).map((route) => route.slice("/tags/".length));
const tagName = (slug) => slug.split("-").map((part) => part.charAt(0).toUpperCase() + part.slice(1)).join(" ");
const priorityComics = ["dollars-store", "kitten-reason", "werewolf-care"];
const comicsNewestFirst = [...priorityComics.filter((slug) => comicSlugs.includes(slug)), ...comicSlugs.filter((slug) => !priorityComics.includes(slug))];
const tagModels = tagSlugs.map((slug, index) => ({
  id: index + 1,
  slug,
  name: tagName(slug),
  comics: [],
}));

const comics = comicsNewestFirst.map((slug, index) => ({
  id: index + 1,
  slug,
  title: tagName(slug),
  body: index === 0 ? "A **fixture** comic for exercising the static build. [Read Kitten Reason](/comic/kitten-reason)." : "",
  post_date: `2026-01-${String(Math.max(1, 28 - index)).padStart(2, "0")}`,
  meta_description: `The ${tagName(slug)} sorrowbacon comic.`,
  image_alt_text: `${tagName(slug)} sorrowbacon comic`,
  media: slug === "kitten-reason" ? adjacentComicMedia : comicMedia,
  tags: slug === "dollars-store"
    ? [tagModels.find((tag) => tag.slug === "food-bringer"), tagModels.find((tag) => tag.slug === "the-cashier")].filter(Boolean)
    : [tagModels[index % tagModels.length]],
}));

for (const tag of tagModels) {
  const matching = comics.filter((comic) => comic.tags.some((comicTag) => comicTag.slug === tag.slug) || (tag.slug === "food-bringer" && comic.slug === "love-me"));
  tag.comics = matching.map((comic) => ({ slug: comic.slug, title: comic.title }));
}

const newestIndex = Object.fromEntries(comicsNewestFirst.map((slug, index) => [slug, index]));
const prevNext = Object.fromEntries(comicsNewestFirst.map((slug, index) => [slug, {
  prev: comicsNewestFirst[index + 1] ?? null,
  next: index > 0 ? comicsNewestFirst[index - 1] : null,
}]));
const content = {
  site: {
    site_title: "sorrowbacon | a comic",
    meta_title: "A comic about cats and humans",
    meta_description: "A comic about cats and humans, written and illustrated by Millie Ho.",
  },
  comics,
  comicSlugs: comicsNewestFirst,
  front: { ...comics[newestIndex["dollars-store"]], prevNext: prevNext["dollars-store"] },
  prevNext,
  tags: tagModels,
  about: {
    id: 1,
    slug: "about",
    title: "About",
    body: "A **fixture** About page for testing Markdown rendering.",
    meta_description: "About the sorrowbacon comic.",
    media: { id: 2, name: "fixture-about", url: "/sb-logo.jpg" },
  },
  archivePageSize: 20,
  archivePageCount: Math.max(1, Math.ceil(comics.length / 20)),
};

await mkdir(path.resolve(".generated"), { recursive: true });
await writeFile(path.resolve(".generated/site-content.json"), `${JSON.stringify(content)}\n`);
await writeLegacyRedirects(content);
await rm(mediaDirectory, { recursive: true, force: true });
await mkdir(mediaDirectory, { recursive: true });
await writeFile(path.join(mediaDirectory, fixtureImageFilename), await readFile(path.resolve("public/menu/home.png")));
for (const variant of fixtureImage.variants) {
  await writeFile(path.join(mediaDirectory, variant.filename), variant.bytes);
}
await writeFile(path.join(mediaDirectory, adjacentFixtureImageFilename), await readFile(path.resolve("public/menu/next-arrow.png")));
for (const variant of adjacentFixtureImage.variants) {
  await writeFile(path.join(mediaDirectory, variant.filename), variant.bytes);
}
console.log(`Prepared fixture content for ${comics.length} comic paths, ${tagModels.length} tag paths, and ${content.archivePageCount} archive pages.`);
