import { readFile } from "node:fs/promises";
import path from "node:path";

export interface Media {
  id: number;
  name: string;
  url: string;
  width?: number;
  height?: number;
  variants?: Array<{ url: string; width: number }>;
}

export interface Tag {
  id: number;
  name: string;
  slug: string;
  comics: Array<{ slug: string; title: string }>;
}

export interface Comic {
  id: number;
  slug: string;
  title: string;
  body: string;
  post_date: string;
  meta_description: string;
  image_alt_text: string;
  media: Media | null;
  tags: Tag[];
  prevNext?: { prev: string | null; next: string | null };
}

export interface AboutPage {
  id: number;
  slug: string;
  title: string;
  body: string;
  meta_description: string;
  media: Media | null;
}

export interface SiteContent {
  site: { site_title: string; meta_title: string; meta_description: string };
  comics: Comic[];
  comicSlugs: string[];
  front: Comic;
  prevNext: Record<string, { prev: string | null; next: string | null }>;
  tags: Tag[];
  about: AboutPage;
  archivePageSize: number;
  archivePageCount: number;
}

export async function loadSiteContent(): Promise<SiteContent> {
  const file = path.resolve(".generated/site-content.json");
  try {
    return JSON.parse(await readFile(file, "utf8")) as SiteContent;
  } catch {
    throw new Error("Static content is missing. Run `npm run build` or `npm run build:fixture` first.");
  }
}

export function getArchivePages(content: SiteContent): Comic[][] {
  const pages: Comic[][] = [];
  const pageSize = content.archivePageSize;
  for (let index = 0; index < content.comics.length; index += pageSize) {
    pages.push(content.comics.slice(index, index + pageSize));
  }
  return pages.length ? pages : [[]];
}
