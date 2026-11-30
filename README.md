# Sorrowbacon Astro site

The site is generated as static HTML and assets. It reads published content from SbCascade during the build, copies CMS images into `public/media`, and generates WebP variants at target widths of 480, 768, and 1200 pixels, capped at each source image's width. Comic pages use `srcset` and `sizes` so browsers can choose an appropriately sized variant; the original image remains as a fallback, and GIF/SVG media remains in its original format. The result deploys from `dist`. No CMS API credentials or CMS requests are used by visitors' browsers.

## Local development

Copy `.env.example` to `.env`. Set `API_SERVER` to the CMS origin and `API_KEY` to a read-only token that can read published comics, tags, pages, settings, and their images. The build fetch script loads `.env` locally; existing shell environment variables take precedence. `.env` is ignored by Git.

```sh
npm ci
npm run build
npm run preview
```

`npm run build` creates `dist` from the production CMS data but does not deploy it. Use `npm run preview` to inspect the generated pages locally. For a no-secret test build, use:

```sh
npm run build:fixture
npm test
npm run check
```

Run `npx wrangler dev` after the fixture build if you want to browse it through Cloudflare's local asset router.

`npm run test:e2e` also builds the fixture content, so it replaces the previous local `dist` build.

For local development with CMS content, use:

```sh
npm run dev
```

For development without CMS credentials, `npm run dev:fixture` uses fixture data. The fixture build includes the legacy routes recorded from the previous Next.js build.

## Build and deploy

`npm run build` fetches all published content, generates all comic, tag, and archive pages, validates the old route inventory, downloads image assets, and writes a static site to `dist`.

Astro's opt-in prefetching is configured to use the hover strategy for marked internal links. It warms the static destination page in the browser cache without enabling server rendering or a client-side router.

Cloudflare Workers Builds should use:

- Build command: `npm run build`
- Deploy command: `npm run deploy`
- Production branch: `main`

In the Worker dashboard, add `API_SERVER` as a build variable and `API_KEY` as a build secret under **Settings > Build > Build Variables and Secrets**. Add `ARCHIVE_PAGE_SIZE`, `CMS_MEDIA_HOSTS`, or `WEB_HOST` there as ordinary build variables when needed. These values are used only during the build; the static site does not need CMS credentials at runtime.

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
