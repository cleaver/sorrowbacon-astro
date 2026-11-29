import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { rm, readFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { fetchCmsContent } from "../scripts/fetch-content.mjs";
import { writeLegacyRedirects } from "../scripts/legacy-routes.mjs";

const generatedFile = path.resolve(".generated/site-content.json");
const generatedMedia = path.resolve("public/media");
let mediaUrlOverride: string | null = null;
let mediaContentLengthOverride: string | null = null;
let mediaContentTypeOverride: string | null = null;
let pngBytes: Uint8Array;
let jpegBytes: Uint8Array;

beforeAll(async () => {
  const fixtureImage = () => sharp({
    create: {
      width: 1600,
      height: 800,
      channels: 3,
      background: { r: 255, g: 255, b: 255 },
    },
  });
  pngBytes = await fixtureImage().png().toBuffer();
  jpegBytes = await fixtureImage().jpeg().toBuffer();
});

afterEach(async () => {
  mediaUrlOverride = null;
  mediaContentLengthOverride = null;
  mediaContentTypeOverride = null;
  await rm(path.resolve(".generated"), { recursive: true, force: true });
  await rm(generatedMedia, { recursive: true, force: true });
});

function apiBody(data: unknown) {
  return new Response(JSON.stringify({ data }), { headers: { "content-type": "application/json" } });
}

function comic(id: number, slug: string) {
  return {
    id,
    slug,
    title: slug,
    body: "comic body",
    post_date: "2026-01-01",
    meta_description: "comic description",
    image_alt_text: "comic image",
    media: { id: 100 + id, name: `${slug}.png`, url: mediaUrlOverride ?? `/uploads/${slug}.png` },
    tags: [{ id: 7, slug: "cat", name: "Cat", comics: [] }],
    published: true,
  };
}

function fakeFetch(request: RequestInfo | URL, init?: RequestInit) {
  const url = new URL(request.toString());
  const pathname = url.pathname.replace(/\/+$/, "");
  const requestHeaders = new Headers(init?.headers);
  if (pathname.startsWith("/uploads/")) {
    expect(requestHeaders.get("accept")).toBe("*/*");
    expect(requestHeaders.get("authorization")).toBe(
      url.origin === "https://cms.test" ? "Bearer fixture-token" : null,
    );
    const useOctetStream = mediaContentTypeOverride === "application/octet-stream" && url.pathname.endsWith(".JPG");
    const headers = new Headers({ "content-type": useOctetStream ? "application/octet-stream" : "image/png" });
    if (mediaContentLengthOverride) headers.set("content-length", mediaContentLengthOverride);
    const bytes = useOctetStream ? jpegBytes : pngBytes;
    const responseBody = new ArrayBuffer(bytes.byteLength);
    new Uint8Array(responseBody).set(bytes);
    return Promise.resolve(new Response(responseBody, { headers }));
  }
  expect(requestHeaders.get("accept")).toBe("application/json");
  expect(requestHeaders.get("authorization")).toBe("Bearer fixture-token");
  const dataByPath: Record<string, unknown> = {
    "/api/comics": url.searchParams.get("select") === "slug" ? ["new", "old"] : undefined,
    "/api/tags": url.searchParams.get("select") === "slug" ? ["cat"] : undefined,
    "/api/settings": [
      { key: "site_title", value: "sorrowbacon | a comic" },
      { key: "meta_title", value: "Cats and humans" },
      { key: "meta_description", value: "A comic." },
    ],
    "/api/pages/about": { id: 4, slug: "about", title: "About", body: "about body", meta_description: "about", media: { id: 104, name: "about.png", url: "/uploads/about.png" } },
    "/api/comics/_front": comic(1, "new"),
    "/api/comics/new": comic(1, "new"),
    "/api/comics/old": comic(2, "old"),
    "/api/tags/cat": { id: 7, slug: "cat", name: "Cat", comics: [{ slug: "new", title: "new" }] },
  };
  const data = dataByPath[pathname];
  if (data === undefined) throw new Error(`Unexpected fixture request path ${pathname}`);
  return Promise.resolve(apiBody(data));
}

describe("CMS static content export", () => {
  it("fetches all published routes, localizes images, and keeps the API token out of output", async () => {
    const content = await fetchCmsContent({
      env: { API_SERVER: "https://cms.test", API_KEY: "fixture-token", ARCHIVE_PAGE_SIZE: "1" },
      fetchImpl: fakeFetch,
      validateLegacyRoutes: false,
    });

    expect(content.comicSlugs).toEqual(["new", "old"]);
    expect(content.front.prevNext).toEqual({ prev: "old", next: null });
    expect(content.archivePageCount).toBe(2);
    expect(content.site.site_title).toBe("sorrowbacon | a comic");
    expect(content.comics[0].media).toMatchObject({
      url: "/media/cms-101.png",
      width: 1600,
      height: 800,
      variants: [480, 768, 1200].map((width) => ({
        url: `/media/cms-101-${width}.webp`,
        width,
      })),
    });
    const smallVariant = await sharp(await readFile(path.join(generatedMedia, "cms-101-480.webp"))).metadata();
    expect(smallVariant).toMatchObject({ format: "webp", width: 480, height: 240 });
    expect(await readFile(path.join(generatedMedia, "cms-101.png"))).toEqual(pngBytes);
    expect(content.about.media?.url).toBe("/media/cms-104.png");
    expect((await readFile(generatedFile, "utf8")).includes("fixture-token")).toBe(false);
  });

  it("rejects media hosts outside the CMS allowlist", async () => {
    const requests: string[] = [];
    mediaUrlOverride = "https://attacker.test/image.png";
    const fetchWithForeignMedia = (request: RequestInfo | URL, init?: RequestInit) => {
      const url = new URL(request.toString());
      requests.push(url.href);
      if (url.pathname.startsWith("/uploads/")) return Promise.resolve(new Response("", { status: 404 }));
      return fakeFetch(request, init);
    };

    await expect(fetchCmsContent({
      env: { API_SERVER: "https://cms.test", API_KEY: "fixture-token" },
      fetchImpl: fetchWithForeignMedia,
    })).rejects.toThrow("CMS media host is not permitted");
    expect(requests.some((url) => url.includes("/uploads/"))).toBe(false);
  });

  it("requests allowlisted off-origin media without sending the CMS token", async () => {
    mediaUrlOverride = "https://media.cms.test/uploads/new.png";
    const content = await fetchCmsContent({
      env: {
        API_SERVER: "https://cms.test",
        API_KEY: "fixture-token",
        CMS_MEDIA_HOSTS: "media.cms.test",
      },
      fetchImpl: fakeFetch,
      validateLegacyRoutes: false,
    });

    expect(content.comics[0].media?.url).toBe("/media/cms-101.png");
  });

  it("uses the filename extension when SbCascade labels uppercase JPG uploads as octet-stream", async () => {
    mediaUrlOverride = "/uploads/new.JPG";
    mediaContentTypeOverride = "application/octet-stream";
    const content = await fetchCmsContent({
      env: { API_SERVER: "https://cms.test", API_KEY: "fixture-token" },
      fetchImpl: fakeFetch,
      validateLegacyRoutes: false,
    });

    expect(content.comics[0].media?.url).toBe("/media/cms-101.jpg");
  });

  it("rejects media larger than Cloudflare's static asset limit", async () => {
    mediaContentLengthOverride = String(25 * 1024 * 1024 + 1);
    await expect(fetchCmsContent({
      env: { API_SERVER: "https://cms.test", API_KEY: "fixture-token" },
      fetchImpl: fakeFetch,
      validateLegacyRoutes: false,
    })).rejects.toThrow(/Cloudflare's 25 MiB static asset limit/);
  });

  it("fails the build if a recorded legacy URL has neither a page nor redirect", async () => {
    await expect(writeLegacyRedirects({ comics: [], tags: [], archivePageCount: 1 }))
      .rejects.toThrow(/Legacy URL \/.+ is missing from the static build/);
  });
});
