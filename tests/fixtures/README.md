# Legacy route inventories

- `legacy-routes.txt` records the 40 routes in the linked Next.js site's checked-in `.next/prerender-manifest.json` at the time this Astro migration began.
- `live-legacy-routes.txt` records 349 routes extracted from the live site's public Next.js archive pages on 2026-11-29: 276 published comic pages, 54 tag pages, 14 archive pages, and five fixed routes. It covers every comic and tag linked from those archive records.

The build requires every inventory URL to be generated or to have an explicit redirect in `src/data/legacy-redirects.json`. The CMS API remains the source of truth for published routes on each real build, so comics published after this snapshot are included automatically.
