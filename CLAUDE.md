# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What This Is

A volleyball event planner web app — manages events, participants, payments, and QR code generation for Czech bank transfers. Built with React 19 + TypeScript, deployed on Vercel with Upstash Redis backend.

## Commands

```bash
npm run dev              # Start both frontend (:5173) and API (:3001) servers
npm run dev:vite         # Frontend only (Vite dev server)
npm run dev:api          # API only (Express proxy with tsx watch)
npm run build            # tsc + vite build
npm test                 # Vitest in watch mode
npm test -- --run        # Run tests once
npm test -- --run --coverage  # With coverage
npm run lint             # ESLint check
npm run lint:fix         # ESLint auto-fix
```

## Linting & Pre-commit

- **ESLint** (`eslint.config.js`): Flat config with `typescript-eslint`, `react-hooks`, `react-refresh`.
- **Key rules**: `@typescript-eslint/no-unused-vars` (warn, `_` prefix ignored), `no-explicit-any` off, `set-state-in-effect` off (data loading pattern).
- **`services/storage.ts`**: `rules-of-hooks` disabled — `useApi()` is a regular function, not a React hook.
- **Pre-commit hook**: Husky + lint-staged — runs `eslint --max-warnings=0` on staged `*.{ts,tsx}` files before each commit.

## Architecture

### Frontend (SPA)
- **Entry**: `index.tsx` → `App.tsx` (central state holder, no Redux/Context)
- **Components**: `components/` — functional components with hooks, Tailwind CSS, Lucide icons
- **Views**: Login → Calendar/List toggle → Event detail (all state-driven, no router)

### Backend (Vercel Serverless Functions)
- **Handlers in `api/`**: `users.ts`, `events.ts`, `events-batch.ts`, `attendance.ts`, `photos.ts`, `bank-accounts.ts`, `sport-configs.ts`, `stats.ts`, `teams.ts`, `issues.ts`
- Each handler follows Vercel's `(req, res)` pattern with method-based routing inside
- Local dev uses Express wrapper (`scripts/dev-server.ts`) that adapts Express req/res to Vercel interface
- Vite proxies `/api/*` → `localhost:3001` in development

### Data Layer (Upstash Redis)
- **Credentials**: `volejbal_KV_REST_API_URL` and `volejbal_KV_REST_API_TOKEN` in `.env.local`
- **Key schema**:
  - `user:{id}`, `users:all` (set of IDs)
  - `event:{id}`, `events:all` (set of IDs)
  - `attendance:{eventId}_{userId}`, `attendance:event:{eventId}` (set), `attendance:user:{userId}` (set)
  - `photo:{id}` (base64 data), `bankaccount:user:{userId}`, `bankaccounts:users` (set)
  - `team:{teamId}:sportconfigs` (JSON array of `SportConfig`)
  - `issue:{id}`, `issues:all` (set of IDs)
- Events are stored **without** participants — hydrated on GET by joining attendance + user data
- `services/storage.ts` abstracts API calls; falls back to localStorage in tests (detects VITEST env)

### Types
All domain types in `types.ts`: `SportEvent` (and deprecated `VolleyballEvent`), `SportConfig` (`maxPlayers`, `minPlayers`, `defaultCost`, `defaultLocation`, `teamSize`), `User`, `BankAccount`, `Participant`, `AttendanceRecord`, `DebtItem`, `ViewMode`, `Issue`, `IssueTag`, `IssueStatus`, plus `resolveSportConfig()` / `normalizeSportConfig()`.

## Key Patterns

- **Sport config resolution**: Always resolve sport settings via `resolveSportConfig(sportType, sportConfigs)` (`types.ts`) so `EventList` / `EventCard`, `EventDetail`, `SettingsDrawer`, and `CreateEventModal` share identical `maxPlayers` and `minPlayers` (`volejbal: 6`, `tenis: 2`, `badminton: 2`). Both `/api/sport-configs` and `services/storage.ts` normalize legacy persisted configs missing `minPlayers` and clamp `minPlayers` to `[1, maxPlayers]`.
- **Participant hydration**: Events API joins attendance records with user data to build `participants[]` on read
- **Cascade deletes**: Deleting a user/event also removes related attendance records, photos, and index entries
- **Photo storage**: Photos stored as base64 in separate Redis keys (`photo:{id}`), referenced by lightweight URL in user object
- **Czech payment QR codes**: SPD format with IBAN conversion from Czech account numbers (e.g., `123456789/0100`)
- **Sorting**: Czech locale (`cs`) collation for alphabetical user sorting
- **Recurring events**: `utils/recurrence.ts` generates arrays of ISO dates (weekly/biweekly, capped at 26). Batch-created via `POST /api/events-batch` with atomic Redis pipeline.

## Testing

- Vitest with `jsdom` default environment and React Testing Library (`46` test files, `584` passing tests + `2` skipped)
- Node CLI script tests using `jimp` 2.x (`scripts/optimize-prod-photos.test.ts`) opt into `// @vitest-environment node` (with `typeof window !== 'undefined'` guards in `setupTests.ts`) to avoid cross-realm `Uint8Array` `instanceof` mismatches in `jsdom`
- Tests co-located with components (`*.test.tsx`) or under `tests/api/`
- Storage tests use localStorage fallback (no Redis needed)

## Release Notes

### v1.15.0 — Event List Capacity Sync & Minimum Players Warnings (2026-11-30)

#### ⚠️ Minimum Players Setting & Warnings (`types.ts`, `SettingsDrawer.tsx`, `EventDetail.tsx`, `EventCard.tsx`)
- **`SportConfig.minPlayers`**: Added `minPlayers?: number` with defaults (`volejbal: 6`, `tenis: 2`, `badminton: 2`) and helper functions `getDefaultMinPlayers()`, `normalizeSportConfig()`, and `resolveSportConfig()`.
- **Settings UI**: `SettingsDrawer` ("Typy sportů") now displays and edits `Min hráčů` alongside `Max hráčů` and `Výchozí cena`, validating `1 <= minPlayers <= maxPlayers`. `CreateEventModal` shows `Min` and `Max hráčů` in its sport info line.
- **API & Storage Normalization**: `api/sport-configs.ts` (`GET`/`PUT`) and `services/storage.ts` normalize legacy configs missing `minPlayers` and clamp values within `[1, maxPlayers]`.
- **EventDetail Warning Banner**: Displays `min-players-warning-banner` at the top of the main content area (visible on desktop and all mobile tabs) for upcoming events when `countJoined < minPlayers`.
- **EventCard Badge**: Displays `min-players-badge` (`Chybí X do min.`) on upcoming event cards when below `minPlayers`.

#### 🔄 EventList / EventCard Capacity Sync (`components/EventList.tsx`, `components/EventCard.tsx`, `components/EventDetail/EventDetail.tsx`)
- **`EventList` → `EventCard` prop fix**: `EventList` now passes `sportConfigs={sportConfigs}` to `EventCard` so list capacity pills reflect team Settings instead of hardcoded defaults.
- **Fallback fix**: `EventDetail` uses `resolveSportConfig(event.sportType, sportConfigs)` instead of falling back to hardcoded `'volejbal'` (`maxPlayers: 12`) when `sportConfigs` is empty.

#### 🔧 Tooling & CI (`scripts/optimize-prod-photos.test.ts`, `setupTests.ts`)
- Updated Vitest environment for `scripts/optimize-prod-photos.test.ts` to `node` (and guarded `window` references in `setupTests.ts`) for `jimp` 2.2.0 compatibility.

#### ✅ Tests
- Added coverage across `components/EventList.test.tsx`, `components/EventCard.test.tsx`, `components/EventDetail.test.tsx`, `components/SettingsDrawer.test.tsx`, `services/storage.test.ts`, and `tests/api/sport-configs.test.ts`.

### v1.13.0 — UX Architecture, Slide-Over Drawers, Athletic Login & Reload Toast (2026-10-13)

#### 🗄️ Slide-Over Drawers (`components/SettingsDrawer.tsx`, `components/AppMenuDrawer.tsx`)
- **SettingsDrawer**: Replaces monolithic modal with a responsive right-side slide-over drawer (500–540px desktop, full-width mobile). Organized into 4 segmented tabs: Profil (user profile & multisport), Účty (bank accounts), Sporty (sport rules & limits), and Tým (team security & password changes).
- **AppMenuDrawer**: Replaces 8-icon clutter in the desktop header with a unified user profile menu drawer. Groups tools into clean categories: Správa & Nástroje, Data & Export, and Účet & Tým.
- **Backward Compatibility**: `BankAccountSettingsModal.tsx` re-exports `SettingsDrawer` maintaining full backward compatibility.

#### 📅 Compact Calendar View (`components/CalendarView.tsx`)
- **[Týden | Měsíc] toggle**: Switch between 7-day strip view and full monthly grid.
- **Vertical space savings**: Compact weekly strip reduces height from ~300px to ~70px, saving ~220px to display upcoming match cards immediately above the fold.

#### 👟 Athletic Lifestyle Login Screens (`components/LoginScreen.tsx`, `components/TeamLoginScreen.tsx`)
- **Desktop aesthetic**: Deep gradient mesh backdrop (`slate-950` to `indigo-950`), frosted glass cards (`backdrop-blur-xl`), and ambient glowing orbs.
- **Mobile edge-to-edge flat redesign**: Full bleed to all screen edges (`100dvh`, zero outer padding/borders on mobile), modern flat athletic layout with clean inputs (`bg-slate-100 border-0 md:border md:bg-slate-50`), flat buttons, and zero clutter.
- **Interactive player cards**: Gradient letter avatars, micro-interactions (`hover:-translate-y-0.5`, `hover:shadow-md`, `active:scale-95`).
- **Ergonomic search**: Diacritic-insensitive search with inline clear button (`✕`).
- **Cohesive TeamLoginScreen**: Styled to match with full-bleed flat mobile layout, frosted tabs, and toggleable password fields.

#### 🔄 Data Reload Micro-Interactions & Toast (`components/ReloadToast.tsx`, `App.tsx`)
- **ReloadToast**: Non-blocking floating status pill in bottom-right corner. Features `loading` (spinner + "Aktualizace dat…") and `success` (emerald checkmark badge + "Data byla aktualizována") states.
- **Spinning button feedback**: Guarantees at least 600ms of smooth `animate-spin` on manual refresh trigger across desktop, mobile, and drawer buttons.

#### 📱 Mobile Layout Architecture & Ergonomics (`MobileHeader.tsx`, `MobileBottomNav.tsx`, `App.tsx`)
- **Fixed Viewport Shell**: Switched to `h-[100dvh] max-h-[100dvh] overflow-hidden` container preventing document jumpiness and double scroll momentum conflicts on mobile browsers.
- **Sticky Gradient Header**: `MobileHeader` remains pinned at top with sleek athletic gradient (`blue-700` to `blue-800`), responsive button cluster, and balanced detail view headers.
- **Elevated FAB Bottom Nav**: Modern frosted glass bottom bar with elevated center circular action button (`Plus`) for rapid event creation.
- **Native Single-Layer Scrolling**: Removed nested scroll containers from `EventDetail` and eliminated duplicate back buttons in `StatsPage`.
- **Default Week Strip on Mobile**: Mobile defaults to compact week strip, displaying upcoming matches immediately above the fold without scrolling.

#### ✅ Tests (36 new, 469 total across 32 files)
- `components/SettingsDrawer.test.tsx` — 12 tests: tabs, bank accounts, sports config, password update.
- `components/AppMenuDrawer.test.tsx` — 10 tests: backdrop, close, actions routing.
- `components/CalendarView.test.tsx` — 6 tests: week/month toggles, date selection.
- `components/ReloadToast.test.tsx` — 4 tests: idle, loading, success states, test IDs.
- `components/MobileHeader.test.tsx` — 4 new tests: refresh trigger and spinning animation.

### v1.12.0 — Event Time Editing, Non-blocking Refresh & Score Input Ergonomics (2026-10-11)

#### ⏰ Event Time Inline Editing (`components/EventDetail/`)
- **Header time display**: Event detail header now shows the event time prominently with a `Clock` icon next to location.
- **Inline editing**: Added inline editing for event time (with Enter/Save and Escape/Cancel), calling `onUpdate({ ...event, time })`.
- **Tests**: 4 new tests in `components/EventDetail.test.tsx` verifying time render, edit input, save callback, and cancel.

#### 🔄 Non-blocking Background Refresh (`hooks/useDataLoading.ts`, `App.tsx`)
- **Non-blocking refresh**: Background data refreshes (on tab visibility return) no longer display a full-screen blocking overlay.
- **Corner refresh indicator**: Subtle non-blocking status pill displayed in the bottom-right corner during background reload.
- **Initial load overlay**: Full-screen loader only shown on initial cold start when no events are cached yet.

#### 🏆 Score & Numeric Input Ergonomics (`ScoreEditor.tsx`, `useScoreTracking.ts`, `BankAccountSettingsModal.tsx`)
- **Empty input handling**: Set scores editing state converted from numbers to strings with numeric input mode, allowing users to clear and type digits naturally without a stuck `0`.
- **Sport config inputs**: Max players and default cost inputs converted to numeric text inputs with clean placeholders.

### v1.11.0 — Auto-Attend & Stats Ranking Fix (2026-08-12)

#### ⚡ Auto-Attend Setting (`components/BankAccountSettingsModal.tsx`)
- **New Settings section**: "Automatická účast" — one checkbox per sport type (Volejbal, Tenis, Badminton).
- **Persisted on `User`**: New optional field `autoAttendSportTypes?: SportType[]` stored via existing `PUT /api/users` merge logic.
- **Auto-join on create**: When a new event is created whose `sportType` is in the user's `autoAttendSportTypes`, the user is automatically added as a `'joined'` participant. Works for both single events and recurring batch-created events.

#### 📊 Stats Ranking Fix (`services/statsEngine.ts`)
- **Composite score**: Leaderboard now sorts by `round(eloRating × (0.5 + 0.5 × attendanceRate))` instead of raw ELO. A high-ELO player who rarely attends is ranked below a slightly-lower-ELO player who shows up consistently.
- **`'maybe'` streak reset**: `'maybe'` attendance status now resets the streak (same as `'declined'`). Previously it silently froze the streak counter, inflating longest-streak values.
- **StatsPage display**: Leaderboard "ELO" column renamed to "Skóre"; shows composite score with raw ELO in parentheses. Subtitle updated to explain the formula.

#### 🛡️ Defensive Fix (`hooks/useDataLoading.ts`)
- `setEvents` calls in `createEvent`, `createEventsBatch`, `updateEvent`, `deleteEvent`, and `loadEvents` now fall back to `[]` if the API returns `null`/`undefined`, preventing a render crash on unexpected API responses.

#### ✅ Tests (14 new, 316 total)
- `components/BankAccountSettingsModal.test.tsx` — 7 tests: section heading, per-sport checkboxes, unchecked default, checked state, add/remove toggle, error handling.
- `App.test.tsx` — 3 tests: auto-attend calls `updateAttendance` on match, skips on mismatch, skips when list is empty.
- `services/statsEngine.test.ts` — 4 tests: composite score formula, attendance-weighted ranking, `'maybe'` streak reset, leaderboard sort.

### v1.10.0 — Weather Forecast in Event Detail (2026-06-15)

#### 🌤️ Weather Badge (`components/EventDetail/WeatherBadge.tsx`)
- **Weather in header**: Event detail header shows weather forecast for Brno (fixed location, 49.1951°N 16.6068°E).
- **Two-column header**: Left column = event info (title, date, location, cost), right column = weather, separated by vertical dividers.
- **Display**: Large weather emoji, Czech label (Jasno, Zataženo, Déšť…), min/max temperature, precipitation % (if > 0).
- **Mobile**: Weather drops below event info on small screens (full width).
- **Forecast range**: Only shown for dates within Open-Meteo's 16-day window; silently hidden for past/far-future events.

#### 🌐 Weather Hook (`hooks/useWeather.ts`)
- **Open-Meteo API**: Free, no API key required. Fetches daily forecast (temp max/min, weather code, precipitation probability).
- **Session cache**: Results cached in `sessionStorage` keyed by date (1-hour TTL) — avoids redundant API calls when switching events.
- **Abort controller**: Cancels in-flight requests when event changes.
- **Graceful degradation**: Returns `null` on error or out-of-range dates.

#### 🗺️ Weather Codes (`utils/weatherCodes.ts`)
- **30 WMO codes** mapped to Czech labels + emoji (☀️ Jasno, ⛅ Polojasno, 🌧️ Déšť, ❄️ Sněžení, ⛈️ Bouřka, etc.).

#### ✅ Tests (7 new, 302 total)
- `hooks/useWeather.test.ts` — 7 tests: valid forecast fetch, future out-of-range, past date, API error, network error, session cache hit, today's date.

### v1.9.0 — Auto-Refresh & Manual Data Reload (2026-06-11)

#### 🔄 Visibility-Based Auto-Refresh (`hooks/useDataLoading.ts`)
- **Tab focus refetch**: When user returns to the app tab after ≥30 seconds, all data (events, users, bank accounts, sport configs) is automatically re-fetched from the server.
- **Throttled**: `lastFetchedAt` ref tracks last fetch timestamp; skips refresh if < 30s elapsed (avoids excessive API calls on rapid tab switching).
- **`refreshAll()` function**: New unified callback that fetches all data in parallel via `Promise.all` and updates the timestamp.
- **Initial load refactored**: Login-triggered `useEffect` now calls `refreshAll()` instead of 4 separate load functions.

#### 🔃 Manual Refresh Button
- **Desktop**: Cyan-themed `RefreshCw` icon button in sidebar header (between Download and Settings). Title: "Obnovit data".
- **Mobile**: `RefreshCw` button in `MobileHeader` calendar view (circular white/translucent style, next to user photo). `data-testid="mobile-refresh"`.
- **Optional prop**: `MobileHeader` accepts `onRefresh?: () => void` — button only renders when provided.

#### ✅ Tests (0 new, 295 total)
- All 295 existing tests pass — no regressions. `onRefresh` prop is optional, so existing `MobileHeader` tests are unaffected.

### v1.8.0 — Issue Tracker Drawer (2026-05-26)

#### 🐛 Issue Tracker (`components/IssueDrawer.tsx`)
- **Slide-out drawer**: Opens from right side with animated slide-in (540px tablet, 600px desktop, full-width mobile).
- **Issue submission form**: Collapsible form with title, description, and tag selector (Bug 🐛 / Vylepšení ✨).
- **Status management**: Any user can change status via dropdown (K vyřešení → Rozpracováno → Hotovo).
- **Filter by status**: Filter buttons with live counts for each status + "Vše" view.
- **Optimistic UI**: Status changes and deletes update instantly with rollback on error.
- **Animations**: Drawer slide-in, backdrop fade, staggered card pop-in (50ms delay per card), form fade-in-up.
- **Data persistence**: Stored in Upstash Redis (`issue:{id}`, `issues:all`). localStorage fallback for tests.

#### 🛠️ API Endpoint (`api/issues.ts`)
- **`GET /api/issues`**: Lists all issues, sorted newest first.
- **`POST /api/issues`**: Creates issue with auto-set `todo` status and timestamps.
- **`PUT /api/issues`**: Updates issue fields (status, title, description).
- **`DELETE /api/issues?id=xxx`**: Removes issue from Redis.

#### 📦 Storage Layer
- **`storage.getIssues()`**, **`createIssue()`**, **`updateIssue()`**, **`deleteIssue()`**: Full CRUD with localStorage fallback.

#### 🎯 Integration
- **Desktop**: Purple 💬 button in sidebar header opens the drawer.
- **Mobile**: "Náměty a chyby" link in settings modal.
- **Czech labels**: K vyřešení, Rozpracováno, Hotovo, Nový námět, Odeslat, Smazat.

#### ✅ Tests (16 new, 290 total)
- `components/IssueDrawer.test.tsx` — 16 tests: render/hide, issue list, tag badges, backdrop/X close, form toggle, submit, clear after submit, status filter, status change, delete, empty state, author display, done styling.

### v1.7.0 — Calendar Export, Multisport Card & Price Input UX (2026-05-15)

#### 📅 Calendar Export (`utils/icalExport.ts`)
- **`generateICS(events)`**: Builds a valid iCalendar (`.ics`) string from all upcoming events (future-only filter built in).
- **`downloadICS(events)`**: Triggers browser file download as `sport-planovac-kalendar.ics`.
- **VEVENT fields**: `DTSTART` from event date+time, `DTEND` +2 hours, `SUMMARY` = title, `LOCATION`, `DESCRIPTION` with cost + participant count.
- **iCal text escaping**: Handles `\`, `;`, `,`, `\n` per RFC 5545.
- **Export buttons**: Desktop sidebar header (Download icon) + mobile calendar view ("Export .ics" button above event list).
- **No external dependencies**: Pure string generation, compatible with Google Calendar, Apple Calendar, Outlook.

#### 🎫 Multisport Card Setting
- **`User.hasMultisportCard?: boolean`**: New optional field on `User` type, persisted via existing `PUT /api/users` merge logic.
- **Settings checkbox**: "Mám Multisport kartu" toggle in `BankAccountSettingsModal` under Profile section. Calls `storage.updateUser()` on toggle.
- **Payment badge**: `PaymentSection` shows `🎫 N× Multisport` purple badge below cost-per-person when joined participants have the card.
- **Hover tooltip**: Badge shows participant names on hover via CSS `group-hover`.
- **Informational only**: No effect on cost-per-person calculation.
- **Data flow**: `useDataLoading` now loads `users` list → `App.tsx` passes `allUsers` to `EventDetail` → computed `multisportUsers` passed to `PaymentSection`.

#### 💰 Price Input UX Fix
- **String-based state**: `totalCost` in `CreateEventModal` and `tempTotalCost` in `EventDetailHeader` changed from `number` to `string`.
- **Focus behavior**: Clicking into a price field showing `0` auto-clears it so user can type directly.
- **Blur behavior**: Leaving an empty price field auto-restores `0`.
- **Conversion**: `Number(value) || 0` on submit/save ensures valid number is persisted.

#### ✅ Tests (9 new, 274 total)
- `utils/icalExport.test.ts` — 9 tests: VCALENDAR structure, DTSTART/DTEND, special char escaping, description content, past event filtering, empty calendar, multiple events, UID format, custom description.

### v1.6.0 — Statistics Redesign (2026-05-11)

#### 📊 New Statistics Engine (`services/statsEngine.ts`)
- **Pure computation functions**: All stats logic extracted from hook into standalone, unit-testable functions.
- **ELO rating system**: Running skill rating (K=32, initial 1000) computed on the fly from game history. Team-averaged for fair multi-player matching.
- **Form trend**: Last 5/10 game win rates vs all-time, with trend detection (up/down/stable, ±10% threshold).
- **Day-of-week heatmap**: Per-user attendance distribution across Mon–Sun.
- **Nemesis & Favorite opponent**: Tracks win/loss record against each opponent (min 3 games).
- **Clutch factor**: Win rate in close sets (≤3pt margin) vs blowout sets (min 5 sets).
- **Reliability score**: 0–100 blending 60% attendance + 40% payment rate.
- **Event health**: Average fill rate, average set margin, top 3 most competitive matches.
- **Extended badges**: 10 badge types including Comeback King, Clutch Hráč, Všední Válečník, plus original 6.

#### 🎯 Per-Metric Data Thresholds
- Each stat independently shows "Nedostatek dat" when its minimum isn't met.
- ELO: min 5 games | Form: min 5/10 games | Nemesis: min 3 games against | Clutch: min 5 close sets | Duos: min 3 games together (raised from 2) | Leaderboard: min 3 events | Day heatmap: min 5 events.

#### 🏆 Redesigned Stats Page
- **Vertical scroll layout**: Single-column, mobile-friendly. No tabs.
- **Žebříček (Leaderboard)**: Sortable table with rank, avatar, ELO, win%, games, reliability. Current user highlighted. ELO column has tooltip explaining the rating system.
- **Moje forma**: Hand-rolled SVG sparkline (30px, blue/green/red) + last 5 rate + trend arrow + V/P result dots.
- **Denní rozložení**: 7-bar horizontal heatmap (Po–Ne) with proportional fill.
- **Soupeři**: Nemesis (😈) and Favorite (😊) opponent cards with win rate.
- **Clutch faktor**: Close-game vs blowout win rate comparison.
- **Přehled (Personal stats)**: Simplified — only Odehráno, Docházka (vs all events), Výhry, Sety, ELO. Removed Platby, Zaplaceno, Dluh, Oblíbené, Spolehlivost. All tiles have hover tooltips.
- **Ocenění**: Horizontal scroll of 10 badge types.
- **Nejlepší dvojice**: Duo stats with raised threshold.
- **Zdraví událostí**: Fill rate gauge + competitive match highlights.
- **Removed**: "Podle sportu" breakdown section.

#### 🔒 Past Event Protection
- **Join button hidden**: "Jdu hrát" / "Na čekací listinu" button not shown for past events.
- **Status toggles disabled**: Inline "Jdu" / "Nejdu" buttons grayed out and unclickable for events whose date has passed.

#### ✅ Tests (30 new, 265 total)
- `services/statsEngine.test.ts` — 30 tests: ELO (4), form trend (6), day heatmap (3), nemesis (3), clutch (3), reliability (3), leaderboard (2), event health (2), badges (2), user stats (1), duo threshold (1).
- Updated `services/useStatistics.test.ts` — duo tests bumped to 3-game threshold.

### v1.5.0 — Recurring Events (2026-05-11)

#### 🔁 Recurring Event Creation
- **"Opakovat událost" toggle**: New section in CreateEventModal lets users create repeating events in a single action.
- **Frequency selector**: Choose between "Každý týden" (weekly) or "Každé 2 týdny" (biweekly).
- **Count input**: Set number of occurrences (2–26, capped at half a year of weekly events).
- **Batch creation**: All recurring events created atomically via a single API call — no partial failures.
- **Dynamic submit button**: Button text reflects event count (e.g. "Vytvořit 8 událostí").

#### 🛠️ Batch API Endpoint (`api/events-batch.ts`)
- **`POST /api/events-batch`**: Accepts `{ events: EventData[] }`, validates array (non-empty, max 26), normalizes IDs and sport types.
- **Atomic Redis pipeline**: All events stored in a single pipeline execution — all-or-nothing semantics.
- **Error handling**: Returns 400 for invalid input (empty array, exceeds max), 405 for wrong method, 500 with `{ error, detail }` on pipeline failure.
- **Response**: `{ success: true, ids: string[], count: number }` on success.

#### 📦 Storage Layer
- **`storage.createEventsBatch()`**: New function that POSTs to `/api/events-batch` with localStorage fallback for tests.
- **`useDataLoading.createEventsBatch()`**: Hook wrapper with loading state management.

#### 🧮 Pure Utility (`utils/recurrence.ts`)
- **`generateRecurringDates(startDate, config)`**: Returns array of ISO date strings based on `RecurrenceConfig`.
- **`RecurrenceConfig`** interface: `{ enabled: boolean; frequency: 'weekly' | 'biweekly'; count: number }`.
- **Internal capping**: Count always clamped to `Math.min(count, 26)`.

#### ✅ Tests (18 new, 235 total)
- `utils/recurrence.test.ts` — 8 tests: disabled, weekly, biweekly, cap at 26, count edge cases, day-of-week preservation, year boundary.
- `components/CreateEventModal.test.tsx` — 10 tests: toggle renders, options visibility, single vs. batch submit, unique IDs, biweekly dates, count clamping, shared properties.

### v1.4.0 — Multi-Strategy Team Rebalancing (2026-04-13)

#### 🔄 Always-Different Team Shuffling
- **Multi-strategy balancing**: "Zamíchat" now rotates through 3 different balanced-team strategies, ensuring every click produces a different team configuration.
- **Previous-team avoidance**: `balanceTeams()` accepts `previousTeams` option; tries up to 12 attempts across strategies to avoid duplicating the current split.
- **`teamsAreSame()` helper**: Compares team configurations regardless of team order or member order within a team.

#### 🎯 3 Balancing Strategies
- **Jittered Snake Draft** (`jitteredSnakeDraft`): Snake-draft with controlled random noise on ratings. Similarly-rated players get shuffled into different positions each time.
- **Greedy Swap** (`greedySwapBalance`): Random initial partition → iterative pairwise swaps to minimize total rating difference.
- **Random Partition** (`randomPartitionBalance`): Random shuffle → hill-climbing optimization picking the best swap per iteration.

#### ✅ Tests (20 new, 207 total)
- `teamsAreSame` — 5 tests: identical, swapped order, different, single-player, reordered members.
- `balanceTeams with previousTeams` — 4 tests: different result, 2-player edge, team size, no-previous.
- `jitteredSnakeDraft` — 3 tests: valid split, fixed size, varied results.
- `greedySwapBalance` — 2 tests: balanced output, varied results.
- `randomPartitionBalance` — 2 tests: correct sizes, hill-climbing balance.
- `balanceTeams with forced strategy` — 3 tests: one per strategy.
- `ALL_STRATEGIES` — 1 test.

### v1.3.0 — Smart Teams, Set Scores & EventDetail Refactor (2026-04-06)

#### 🎯 Balanced Team Splitting
- **Performance-based balancing**: Teams split using snake-draft algorithm based on player win rate + set performance.
- **Blended rating**: `effectiveRating = 0.6 × winRate + 0.4 × setWinRatio` for players with enough data.
- **Minimum data threshold**: Players with < 3 games get group average rating instead of unreliable personal stats.
- **`utils/teamBalancer.ts`**: Exports `computePlayerRatings()`, `balanceTeams()`, `teamRating()`, `extractRounds()`, `teamsAreSame()`, `jitteredSnakeDraft()`, `greedySwapBalance()`, `randomPartitionBalance()`, `BalancingStrategy`, `ALL_STRATEGIES`.

#### 📊 Set Score Tracking
- **Score input per game**: Enter set scores (e.g. 25:20, 18:25) via inline editor in team section.
- **Read-only display**: Color-coded set results + set tally (e.g. "2:1 na sety").
- **Persisted in history**: Scores saved with game rounds and displayed in game history.
- **Feeds balancer**: Set-level performance data improves team balancing accuracy.

#### 🧩 EventDetail Component Split (1 133 → 14 files)
- **4 custom hooks**: `useTeamManagement`, `useScoreTracking`, `useParticipants`, `usePhotoUpload`.
- **6 sub-components**: `EventDetailHeader`, `ParticipantList`, `WaitlistSection`, `TeamSection`, `ScoreEditor`, `PaymentSection`.
- **Shared utilities**: `teamUtils.ts` (team participant sync), `utils/iban.ts` (IBAN conversion).
- **Hook objects pattern**: Sub-components receive hook return objects (e.g. `teamManagement={teamManagement}`) instead of 10+ individual props.
- **`@/` path alias**: All cross-module imports use `@/types.ts`, `@/utils/...`, `@/services/...` pattern.

#### ✨ UX Improvements
- **Spinning shuffle button**: RefreshCw icon animates on "Zamíchat" / "Nová hra" click.
- **Compact login screen**: Horizontal layout with smaller padding.
- **Removed Fotbal/Florbal**: App supports Volejbal, Tenis, Badminton only.
- **Auto team refresh**: Teams update incrementally when participants join/leave.

#### ✅ Tests (27 new, 185 total)
- `utils/teamBalancer.test.ts` — 27 tests: snake-draft, blended rating, min threshold, backward compat, extractRounds.

### v1.2.0 — Async Payments, Stability & Changelog Page (2026-03-29)

#### ⚡ Optimistic Async Updates
- **Payment toggle** (`handlePaymentToggle`): Checkbox flips instantly with optimistic UI; persists to server in background. No full-page reload.
- **Status change** (`handleStatusChange`): Jdu/Nejdu updates instantly; background sync fetches authoritative state. Rollback on error.
- **Per-participant loading**: Only the affected row shows a spinner — rest of the UI stays interactive.

#### 🔧 Fixes
- **Stable participant ordering**: Participants sorted by name (Czech locale `cs`) via `useMemo` — no more random reordering on server sync.
- **Fixed-width payment label**: Checkbox container and "Zaplaceno/Nezaplaceno" text have fixed widths (`w-4 h-4` + `w-[4.5rem]`) — no layout shift on toggle.

#### 📋 Release Notes Page (`ReleaseNotesPage.tsx`)
- Static "Seznam změn" page with full version history (v1.0.0 → v1.2.0)
- Accessible from **desktop header** (ℹ️ info icon) and **mobile settings modal** (link at bottom)
- New `MobileView: 'changelog'` with animated slide-in and back navigation

### v1.1.0 — Mobile Redesign & Code Splitting (2026-03-29)

#### 🎨 Mobile UX Overhaul
- **Section-based mobile navigation**: Mobile view now shows one screen at a time instead of everything stacked in one long scroll.
  - **Calendar screen**: Calendar + upcoming event list. Tap an event card → slides to detail.
  - **Event detail screen**: Full-screen `EventDetail` with animated slide-in. Back button in header returns to calendar.
  - **Stats screen**: Full-screen `StatsPage` accessible from bottom nav.
- **Bottom navigation bar** (`MobileBottomNav`): Fixed bar with 4 slots — Kalendář, floating ➕ FAB, Statistiky, Nastavení. Only visible on mobile (`md:hidden`).
- **Context-aware mobile header** (`MobileHeader`): Shows app name + logout on calendar, back arrow + title on detail/stats views.
- **Slide & fade animations**: `slideInRight` for drill-down transitions, `fadeInUp` for calendar screen entry. CSS keyframes added to `index.html`.
- **Desktop layout unchanged**: All existing desktop two-column layout preserved behind `hidden md:flex` breakpoints.

#### 🧩 Code Splitting (App.tsx: 512 → 276 lines)
- **`utils/debt.ts`**: Pure `calculateDebts()` function extracted from App's inline debt useEffect. No React dependency — trivially unit-testable.
- **`components/EventCard.tsx`**: Reusable event card with selected state styling, participant count, delete button, and optional chevron mode for mobile drill-down.
- **`components/EventList.tsx`**: Event list section with header (upcoming vs. date mode), empty states, back-to-upcoming button, and optional "Přidat" button.
- **`components/MobileBottomNav.tsx`**: Bottom tab bar with grid layout, floating FAB for event creation.
- **`components/MobileHeader.tsx`**: Context-aware mobile header switching between home/detail/stats views.

#### ✅ New Tests (42 tests across 5 files)
- `utils/debt.test.ts` — 9 tests: empty inputs, overdue detection, rounding, multi-event debts, declined participant exclusion.
- `components/EventCard.test.tsx` — 8 tests: rendering, click handlers, selected styles, chevron vs. delete mode.
- `components/EventList.test.tsx` — 10 tests: upcoming vs. date headers, empty states, add button visibility, back button.
- `components/MobileBottomNav.test.tsx` — 8 tests: tab rendering, active highlighting, all click handler routing.
- `components/MobileHeader.test.tsx` — 7 tests: view mode switching, back/logout callbacks, photo display.

