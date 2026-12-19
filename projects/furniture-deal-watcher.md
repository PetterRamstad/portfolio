# Furniture Deal Watcher: finding the same furniture, or a lookalike, at a better price

A local program that finds a watched piece of furniture, or a lookalike that fits the same space, at a better price in other stores. It runs on one PC with no paid APIs, reads stores politely and highlights good finds in a report. Stack: Python, requests, BeautifulSoup, a local image-embedding model (open_clip), self-hosted SearXNG, SQLite and pytest.

<!-- TODO-IMAGE: report.html with good finds on top and candidates grouped by region (demo data) -->

## What it is

A command-line watcher. You add a product page, or describe an item with no product page (for example a frame by size), and a daily run looks for better offers.

What it does:

- Finds the same product in other stores through self-hosted SearXNG search, matched by SKU, GTIN or a strict name match.
- Finds lookalikes in cached store catalogues by photo similarity, then checks that the width is within about 10 cm.
- Groups candidates into Norwegian stores, Scandinavian stores and Other, with prices converted to NOK.
- Re-checks each good find on the live page before showing it.

## My role

I built it on my own in November 2026, working with Claude and Claude Code as coding assistants. I made the owner decisions, such as what counts as a good find. Skills used: Python, requests, BeautifulSoup, NumPy, open_clip, SQLite, pytest, GitHub Actions and PowerShell.

## Why I built it

The README's goal: get told when a piece of furniture you like, or something that looks like it, turns up at a much better price. Its constraints:

- **Completely free:** no paid APIs or services; everything runs on your own PC.
- **Local first:** local models and locally stored results.
- **Polite with stores:** low request rates, respect for robots.txt, and no scraping of FINN, the Norwegian marketplace. The search client skips FINN pages.

## How it works

Pipeline: watched item -> SearXNG search + weekly store catalogues -> product extraction -> size and material from page text -> image similarity -> filters and ranking -> region grouping -> live re-check of good finds -> results.json + report.html.

<!-- TODO-IMAGE: Pipeline diagram matching the stages above -->

**Polite fetching.** One fetcher handles every request: its own RFC 9309 robots.txt parser (wildcards, bounded Crawl-delay), at least 2 seconds between requests to a host, a 24-hour cache, and back-off that skips a store for the run after a 429 or 503. A store that rate-limited a weekly refresh is off by default, not worked around.

**Store adapters.** Eight adapters read JSON-LD or microdata, Next.js page data, a Shopify JSON endpoint or a store listing. Catalogues are sampled from sitemaps or listings and cached for a week.

**Matching.** Photos are compared by cosine similarity of Marqo e-commerce embeddings (open_clip). Sizes and material come from page text and are recorded only when unambiguous; `78/209` is refused, not guessed. A local Ollama vision model is an optional fallback for material only.

**Watch rules.** A watch ranks by looks or by price, can prefer a colour and exclude materials. Each candidate gets a total cost from per-store shipping and pickup fees.

**Good finds.** A find qualifies when it is in a Norwegian or Scandinavian store and at or under the target price, or at least 25% under the original. Lookalikes also need a matching width. They are highlighted; an ntfy push exists but is off by default.

<!-- TODO-IMAGE: Second Brain dashboard Watcher view with good finds and photos (demo data) -->

**Runs.** Each run is logged as ok, partial or failed with per-source status; a failed source is never reported as "no finds". A PowerShell script registers the daily Windows task. My [Second Brain](second-brain.md) dashboard shows results in a read-only Watcher view.

**Testing and CI.** Tests use saved store pages and robots.txt files and a stub embedder, offline. GitHub Actions runs pytest on Python 3.11 on every push and pull request.

## What I learned

- **Test against real data.** Saved robots.txt files showed which rules the parser must handle, and spot-checks on real pages from several stores found size bugs that one store's fixtures missed.
- **Refuse rather than guess.** Ambiguous sizes stay empty, and corrected sizes are display only, since they could create false lookalikes.
- **A failure must not look like success.** SearXNG once returned zero results because its engines could not connect; that now counts as a failed source.
- **Still open:** FINN alert-email ingestion (FINN links are added by hand), the fallback embedding model, some planned stores, a faster vision model, and depth in the lookalike rule.

## Links

- The code is private because the system works on personal data.
- More projects and contact: [github.com/PetterRamstad](https://github.com/PetterRamstad)
