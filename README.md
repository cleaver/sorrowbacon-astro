# Sorrowbacon Astro site

The site is generated as static HTML and assets. It reads published content from SbCascade during the build, copies CMS images into `public/media`, and deploys the result from `dist`. No CMS API credentials or CMS requests are used by visitors' browsers.

## Local development

Copy `.env.example` to `.env` and provide a CMS API token that can read published comics, tags, pages, settings, and their images. `API_SERVER` is the CMS origin. Keep `.env` out of source control.

```sh
npm ci
npm run dev
```

For development without CMS credentials, `npm run dev:fixture` uses fixture data. The fixture build includes the legacy routes recorded from the previous Next.js build.

## Build and deploy

`npm run build` fetches all published content, generates all comic, tag, and archive pages, validates the old route inventory, downloads image assets, and writes a static site to `dist`.

Cloudflare Workers Builds should use:

- Build command: `npm run build`
- Deploy command: `npm run deploy`
- Production branch: `main`
- Build secrets: `API_SERVER`, `API_KEY`, and optionally `ARCHIVE_PAGE_SIZE`, `CMS_MEDIA_HOSTS`, and `WEB_HOST`

The Astro project is configured for static Workers assets. The Cloudflare setup should connect the repository to Workers Builds and use a production Deploy Hook for CMS publish events. Keep the hook URL in SbCascade server configuration and the CMS API token in Cloudflare's build secrets.

Both the old Next.js build manifest and a current live-site route snapshot are checked on every CMS build. If content changes would remove an old URL, add a deliberate mapping in `src/data/legacy-redirects.json` before deploying. Otherwise, the build fails rather than silently dropping that path. Cloudflare serves the generated `404.html` for unknown paths and normalizes trailing slashes to the no-slash URLs used by the old site. See `tests/fixtures/README.md` for the route inventories' sources and capture date.

## Checks

```sh
npm test
npm run check
npm run test:e2e
npm audit
```

`npm run test:e2e` builds the complete legacy URL fixture and tests every recorded path through `wrangler dev`, including redirects, navigation, archive paging, sharing, and the 404 page.
