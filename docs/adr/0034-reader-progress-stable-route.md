---
status: accepted
date: 2026-12-16
---

# Reader progress writes use a stable route, not a server action

A reader left open across a deployment stopped saving progress. Next.js Server Actions are addressed by an ID generated for each build; the already-loaded client still held the old ID, so every debounced write after the redeploy reached the new server as an `UnrecognizedActionError` (`Server Action "<id>" was not found on the server`). `ReadProgressSession` caught the failure, showed `BOOK_PROGRESS_UPDATE_ERROR`, and the next debounce or unmount tried the same stale ID again: the reader kept showing pages while nothing after the deploy was persisted, until the user lost the current page. The server action contract itself was fine; the address was tied to the build.

Reader progress writes now go to a stable same-origin HTTP endpoint, `POST /api/reader/progress` (`src/app/api/reader/progress/route.ts`), whose URL is independent of build IDs. The route validates a strict JSON payload (`bookId`, positive integer `page`, optional boolean `completed`, optional `seriesId`), refuses cross-site fetches (`Sec-Fetch-Site` other than `same-origin` / `none`) and non-JSON content types, and returns an `ActionResult` with `Cache-Control: no-store`. The proxy still requires a valid session on every `/api/*` route (ADR 0033), and the handler delegates to `writeReadProgress` (`src/lib/reader/read-progress-write.ts`), the same `runProviderAction` mutation the `updateReadProgress` server action wraps — same session/anonymous handling, active-provider factory and `invalidateReadProgress(seriesId)` recipe, declared once. The reader calls it through `persistReadProgress` (`src/lib/reader/read-progress-client.ts`) with `credentials: "same-origin"`, `cache: "no-store"` and `keepalive: true`, so the flush on `pagehide` or unmount can outlive the page. `updateReadProgress` remains a server action for the non-reader surfaces (`ReadProgressMutationsProvider`), which can reload after a deployment because they are user-triggered from a freshly loaded page.

## Considered options

- Keep the server action and reload the reader (or replace the history entry) when `UnrecognizedActionError` is caught: rejected. The whole point is to keep the open book and its current page; a forced reload interrupts reading and may land on an older saved page, the exact loss the fix avoids. Retrying the same action ID can never succeed after the server replaced the build.
- Pin the server action ID to a constant so it survives builds: rejected. Action IDs are framework-managed build artifacts, not a public contract, and bypassing that would couple the app to Next.js internals and keep the failure mode for every other action.
- Use `navigator.sendBeacon`: rejected. It cannot reliably carry a JSON `Content-Type`, so the route could not apply the same JSON/CSRF guard and a normal `fetch` response (`ActionResult`) would be unavailable.
- Fold the write into an existing route: rejected. Media routes are addressed by kind and stream bytes (ADR 0027); mixing mutations into them would blur the cache/error policy and force a provider branch outside the transport. Progress is a single dedicated mutation route.

## Consequences

- This adds one deliberate exception to the "no client-side `fetch` to internal APIs when a server action exists" rule (alongside the image/search proxies), limited to the reader's continuous progress write. A deployment no longer changes the endpoint an already-open reader posts to. The fix takes effect from a build containing both the route and the client; subsequent deployments preserve open sessions.
- The write path has one implementation: `writeReadProgress` is shared by the route and the `updateReadProgress` server action, so provider resolution, anonymous mode, error codes and cache invalidation cannot drift between the two surfaces.
- The reader hook still owns the debounce, serialization, immediate last-page completion and flush; `persistReadProgress` only translates one update to the route and back to an `ActionResult`, normalizing the proxy's `401` envelope to `AUTH_UNAUTHENTICATED` so the reader gets the localized error. A failed POST still surfaces `BOOK_PROGRESS_UPDATE_ERROR` as before.
- CSRF relies on the existing `SameSite=Lax` session cookie, the proxy's session gate, the JSON content-type requirement (which forces a CORS preflight cross-origin) and the `Sec-Fetch-Site` check; non-browser clients without the header are accepted. The route never caches and never exposes credentials; upstream calls still go through `getProvider` and `ProviderTransport`.
- Future reader writes that must survive a deployment should use this stable endpoint (or extend its payload) rather than a build-scoped action; other mutations stay on the runner-backed server-action surface.
