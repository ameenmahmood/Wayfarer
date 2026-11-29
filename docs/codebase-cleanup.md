# Codebase cleanup — November 29, 2026

This pass removes code that the current site cannot reach and styles for markup it no longer renders. It does not introduce a new design or change application behavior.

Pre-cleanup originals of all modified or removed source and test files are preserved in [`archive/2026-11-29-codebase-cleanup/`](../archive/2026-11-29-codebase-cleanup/). This includes deleted modules and the original versions of partially cleaned files, so removed CSS, helpers, and tests remain recoverable. The archive is excluded from test discovery and sits outside the TypeScript project and application imports. The reductions below describe active source and build output, not total repository storage including archived copies.

## Findings and changes

- A TypeScript import graph starting at `src/main.tsx`, including dynamic imports, found four unreachable modules: `RoutePlanner.tsx`, `ScheduleAdjustments.tsx`, `TravelLeg.tsx`, and `adjustSchedule.ts`. Their older controls had already been replaced or removed from the interface. These modules and their exclusive helpers were removed. All remaining application modules are reachable from the entry point.
- Removed the unused `Action` component, store `create` wrapper, obsolete cover type, and unused imports. Helpers and types used only inside their own module no longer have unnecessary exports.
- Removed 367 CSS selector entries for obsolete markup, plus 22 earlier identical declarations with the same selectors and enclosing conditions. Existing rule order, responsive conditions, differing-value fallbacks, and active styles remain in place. Generated class names for activity types, trip thumbnails, idea statuses, and navigation sections were explicitly retained.
- Moved `zod` to development dependencies: it is used by the Node-based Edge Function tests, while the deployed Deno function has its own pinned `npm:zod` import. No dependency versions changed. The remaining browser dependencies are all used.
- Enabled `noUnusedLocals` and `noUnusedParameters` so the normal TypeScript build rejects unused locals, parameters, and imports. These checks do not detect unreachable exported modules; future cleanup should also inspect the entry-point import graph.

## Measured reduction

| Measure | Before | After |
| --- | ---: | ---: |
| Files in `src/` | 56 | 52 |
| Total source bytes | 635,502 | 539,180 |
| Production CSS bytes, approximately | 142.60 KB | 117.15 KB |
| Gzipped production CSS, approximately | 25.50 KB | 21.41 KB |

Source is about 15.2% smaller, and the built stylesheet is about 17.8% smaller before compression. The JavaScript payload size is unchanged because the bundler already excluded the retired code.

## Verification

- Baseline: 311 tests passed across 36 files; the connected production build passed.
- After cleanup: 266 tests passed across 33 files; TypeScript and the connected production build passed.
- The GitHub Pages build with `VITE_BASE_PATH=/Wayfarer/` also passed. The generated shell and all 18 precache URLs use the correct base path.
- The 45 removed test cases exercised the retired optimizer, schedule-adjustment, and travel-leg implementations. Existing assertions for time-zone handling, daylight-saving validation, multi-day stays, activity forms, flight fields, and saved-transfer preservation were retained from the mixed test files. Tests for the current route connectors, transport editor, itinerary alerts, money, synchronization, invitations, backend permissions, and offline shell remain.
- All 15 generated JavaScript chunks are byte-for-byte identical after normalizing generated asset filenames. This comparison includes the entry bundle and lazy-loaded sections.

Browser layout comparisons covered 110 combinations: 11 application states at 320, 390, 430, 768, and 1440 pixels, in light and dark themes. States included the itinerary, expanded activity, activity form, transport form, whole-trip view, saved places, map, ideas, expenses, packing, and members. Final comparisons found no computed-style or layout differences and identical screenshots in all 110 combinations. Transient screenshot differences were rerun after the page settled.

The comparisons use an isolated local demo with external requests blocked and service workers disabled. Original and cleaned CSS are applied to the same application DOM, comparing computed styles of rendered elements and their generated content, element bounds, and screenshots. This checks CSS behavior independently of the JavaScript equivalence check. It does not exercise live Google services or make changes to private trips.

Backend functions, database migrations, stored record formats, authentication behavior, deployment configuration, and existing user data were not modified. Historical verification notes remain historical records. The existing production warning about the entry JavaScript chunk exceeding 500 KB remains; splitting it is outside this behavior-preserving cleanup.
