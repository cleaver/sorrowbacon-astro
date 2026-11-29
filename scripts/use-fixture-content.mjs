import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { writeLegacyRedirects } from "./legacy-routes.mjs";
import { readLegacyRoutes } from "./legacy-route-inventory.mjs";

const routeList = await readLegacyRoutes();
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
  body: index === 0 ? "A **fixture** comic for exercising the static build." : "",
  post_date: `2026-01-${String(Math.max(1, 28 - index)).padStart(2, "0")}`,
  meta_description: `The ${tagName(slug)} sorrowbacon comic.`,
  image_alt_text: `${tagName(slug)} sorrowbacon comic`,
  media: { id: 1, name: "fixture", url: "/menu/home.png" },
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
console.log(`Prepared fixture content for ${comics.length} comic paths, ${tagModels.length} tag paths, and ${content.archivePageCount} archive pages.`);
