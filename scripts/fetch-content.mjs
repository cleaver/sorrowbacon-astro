import { mkdir, rm, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { loadEnvFile } from "node:process";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { writeLegacyRedirects } from "./legacy-routes.mjs";
import { createResponsiveVariants } from "./image-variants.mjs";

const outputDirectory = path.resolve(".generated");
const mediaDirectory = path.resolve("public/media");
const maxStaticAssetBytes = 25 * 1024 * 1024;
const imageTypesByExtension = {
  ".avif": "image/avif",
  ".gif": "image/gif",
  ".jpeg": "image/jpeg",
  ".jpg": "image/jpeg",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".webp": "image/webp",
};

if (existsSync(".env")) loadEnvFile(".env");

function assertConfig(env) {
  if (!env.API_SERVER) throw new Error("API_SERVER is required for the CMS build fetch.");
  if (!env.API_KEY) throw new Error("API_KEY is required for the CMS build fetch.");
  const serverUrl = new URL(env.API_SERVER);
  if (!["http:", "https:"].includes(serverUrl.protocol)) {
    throw new Error("API_SERVER must use HTTP or HTTPS.");
  }
  return serverUrl;
}

export async function fetchCmsContent({ env = process.env, fetchImpl = fetch, validateLegacyRoutes = true } = {}) {
  const serverUrl = assertConfig(env);
  const headers = {
    Accept: "application/json",
    Authorization: `Bearer ${env.API_KEY}`,
  };
  const apiRoot = new URL("/api/", serverUrl);

  async function getJson(apiPath) {
    const response = await fetchImpl(new URL(apiPath.replace(/^\//, ""), apiRoot), {
      headers,
      redirect: "error",
      signal: AbortSignal.timeout(30_000),
    });
    if (!response.ok) {
      throw new Error(`CMS request failed (${response.status}) for ${apiPath}.`);
    }
    let body;
    try {
      body = await response.json();
    } catch {
      throw new Error(`CMS returned invalid JSON for ${apiPath}.`);
    }
    if (!body || body.errors || !Object.hasOwn(body, "data")) {
      throw new Error(`CMS returned an invalid response for ${apiPath}.`);
    }
    return body.data;
  }

  const [slugResult, tagSlugResult, settingsResult, aboutResult, frontResult] = await Promise.all([
    getJson("comics?select=slug"),
    getJson("tags/?select=slug"),
    getJson("settings"),
    getJson("pages/about"),
    getJson("comics/_front"),
  ]);

  if (!Array.isArray(slugResult) || !Array.isArray(tagSlugResult) || !Array.isArray(settingsResult)) {
    throw new Error("CMS returned an unexpected content index.");
  }

  const newestFirstSlugs = [...new Set(slugResult)];
  const pageSize = Number.parseInt(env.ARCHIVE_PAGE_SIZE || "20", 10);
  if (!Number.isSafeInteger(pageSize) || pageSize < 1) {
    throw new Error("ARCHIVE_PAGE_SIZE must be a positive integer.");
  }

  async function fetchMany(items, loadItem, concurrency = 6) {
    const results = new Array(items.length);
    let nextIndex = 0;
    await Promise.all(
      Array.from({ length: Math.min(concurrency, items.length) }, async () => {
        while (true) {
          const index = nextIndex++;
          if (index >= items.length) return;
          results[index] = await loadItem(items[index]);
        }
      }),
    );
    return results;
  }

  const comics = await fetchMany(newestFirstSlugs, async (slug) => getJson(`comics/${encodeURIComponent(slug)}`));
  const tags = await fetchMany(tagSlugResult, async (slug) => getJson(`tags/${encodeURIComponent(slug)}`));

  const settings = { site_title: "", meta_title: "", meta_description: "" };
  for (const setting of settingsResult) {
    if (Object.hasOwn(settings, setting.key)) settings[setting.key] = setting.value;
  }

  const permittedMediaHosts = new Set([
    serverUrl.hostname.toLowerCase(),
    ...(env.CMS_MEDIA_HOSTS || "").split(",").map((host) => host.trim().toLowerCase()).filter(Boolean),
  ]);
  const downloaded = new Map();

  async function localizeMedia(entity) {
    const media = entity?.media;
    if (!media || typeof media.url !== "string" || !Number.isInteger(media.id)) return null;
    const mediaUrl = new URL(media.url, serverUrl);
    if (mediaUrl.protocol !== "https:" && mediaUrl.hostname !== "localhost" && mediaUrl.hostname !== "127.0.0.1") {
      throw new Error("CMS media URLs must use HTTPS (except local development hosts).");
    }
    if (!permittedMediaHosts.has(mediaUrl.hostname.toLowerCase())) {
      throw new Error(`CMS media host is not permitted: ${mediaUrl.hostname}. Configure CMS_MEDIA_HOSTS if appropriate.`);
    }

    const key = `${media.id}:${mediaUrl.href}`;
    if (!downloaded.has(key)) {
      // SbCascade routes uploads through its HTML-accepting browser pipeline.
      // Request any representation, then validate that it returned an image.
      const mediaHeaders = new Headers({ Accept: "*/*" });
      if (mediaUrl.origin === serverUrl.origin) {
        mediaHeaders.set("Authorization", headers.Authorization);
      }
      const assetPromise = (async () => {
        const response = await fetchImpl(mediaUrl, {
          headers: mediaHeaders,
          redirect: "error",
          signal: AbortSignal.timeout(60_000),
        });
        if (!response.ok) throw new Error(`CMS media request failed (${response.status}) for media ${media.id}.`);
        const responseContentType = response.headers.get("content-type")?.split(";")[0]?.toLowerCase() || "";
        const extFromUrl = path.extname(mediaUrl.pathname).toLowerCase();
        // SbCascade serves uppercase .JPG uploads as application/octet-stream.
        const contentType = responseContentType === "application/octet-stream"
          ? imageTypesByExtension[extFromUrl] || responseContentType
          : responseContentType;
        if (!contentType.startsWith("image/")) {
          throw new Error(`CMS media ${media.id} is not an image (content type: ${responseContentType || "missing"}).`);
        }
        const contentLength = response.headers.get("content-length");
        if (contentLength && Number(contentLength) > maxStaticAssetBytes) {
          throw new Error(`CMS media ${media.id} exceeds Cloudflare's 25 MiB static asset limit.`);
        }
        const extension = /^\.(png|jpe?g|gif|webp|avif|svg)$/.test(extFromUrl)
          ? extFromUrl
          : ({ "image/jpeg": ".jpg", "image/png": ".png", "image/gif": ".gif", "image/webp": ".webp", "image/avif": ".avif", "image/svg+xml": ".svg" }[contentType] || ".img");
        const filename = `cms-${media.id}${extension}`;
        const reader = response.body?.getReader();
        if (!reader) throw new Error(`CMS media ${media.id} has no response body.`);
        const chunks = [];
        let byteLength = 0;
        try {
          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            byteLength += value.byteLength;
            if (byteLength > maxStaticAssetBytes) {
              await reader.cancel();
              throw new Error(`CMS media ${media.id} exceeds Cloudflare's 25 MiB static asset limit.`);
            }
            chunks.push(value);
          }
        } finally {
          reader.releaseLock();
        }
        const bytes = new Uint8Array(byteLength);
        let offset = 0;
        for (const chunk of chunks) {
          bytes.set(chunk, offset);
          offset += chunk.byteLength;
        }
        const imageVariants = await createResponsiveVariants(filename, bytes);
        return { filename, bytes, ...imageVariants };
      })();
      downloaded.set(key, assetPromise);
    }

    const localAsset = await downloaded.get(key);
    return {
      ...media,
      url: `/media/${localAsset.filename}`,
      width: localAsset.width,
      height: localAsset.height,
      variants: localAsset.variants.map((variant) => ({
        url: `/media/${variant.filename}`,
        width: variant.width,
      })),
    };
  }

  const comicsWithLocalMedia = await fetchMany(comics, async (comic) => ({ ...comic, media: await localizeMedia(comic) }));
  const about = { ...aboutResult, media: await localizeMedia(aboutResult) };
  const front = { ...frontResult, media: await localizeMedia(frontResult) };

  const prevNext = Object.fromEntries(newestFirstSlugs.map((slug, index) => [slug, {
    prev: newestFirstSlugs[index + 1] ?? null,
    next: index > 0 ? newestFirstSlugs[index - 1] : null,
  }]));

  const content = {
    site: settings,
    comics: comicsWithLocalMedia,
    comicSlugs: newestFirstSlugs,
    front: { ...front, prevNext: prevNext[front.slug] ?? { prev: null, next: null } },
    prevNext,
    tags,
    about,
    archivePageSize: pageSize,
    archivePageCount: Math.max(1, Math.ceil(comicsWithLocalMedia.length / pageSize)),
  };

  if (!newestFirstSlugs.includes(front.slug)) {
    throw new Error("The CMS front comic is missing from the published comic index.");
  }

  if (validateLegacyRoutes) await writeLegacyRedirects(content);

  await rm(mediaDirectory, { recursive: true, force: true });
  await mkdir(mediaDirectory, { recursive: true });
  for (const assetPromise of downloaded.values()) {
    const { filename, bytes, variants } = await assetPromise;
    await writeFile(path.join(mediaDirectory, filename), bytes);
    for (const variant of variants) {
      await writeFile(path.join(mediaDirectory, variant.filename), variant.bytes);
    }
  }
  await mkdir(outputDirectory, { recursive: true });
  await writeFile(path.join(outputDirectory, "site-content.json"), `${JSON.stringify(content)}\n`);
  console.log(`Loaded ${comicsWithLocalMedia.length} comics, ${tags.length} tags, and ${downloaded.size} local images from the CMS.`);
  return content;
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  await fetchCmsContent();
}
