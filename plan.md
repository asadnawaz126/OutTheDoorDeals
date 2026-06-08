# OutTheDoorDeals — Plan

> Living document. Updated as the plan evolves.
> Last updated: 2026-06-06

---

## Vision

OTTD owns the full car buying journey — from "I don't know what car I want" all the way through to a closed deal. The product is the start and finish line: discovery, comparison, AI-powered negotiation scripts, and follow-through until the customer drives away.

---

## Current State (Built & Working)

- **Two-phase Claude pipeline**: Phase 1 researches current incentives/benchmarks (`DealsResearchService`), Phase 2 generates the full negotiation package (`AnthropicService`)
- **Purchase types**: cash, finance, and lease — each with mode-specific pricing targets and scripts
- **MarketCheck integration (Google Places fully removed)**: dealer inventory, dealer info, single-listing lookup, and taxonomy (makes/models/trims) all come from MarketCheck. See [MarketCheck Integration Notes](#marketcheck-integration-notes) for the field-name quirks we learned the hard way.
- **Backend-owned taxonomy with caching**: `TaxonomyService` exposes `/api/taxonomy/{makes,models,trims}` backed by a `ConcurrentHashMap` cache with 24h TTL — every dropdown in the app reads from this. Migrate to Redis once we have a database.
- **End-to-end flow**: structured "I know what I want" or NLP "I'm still looking" → `/discover` (sidebar filters + card grid) → `/listings/{vin}` (full detail with NeoVIN spec decode) → **`/build-emails/{vin}` 4-step wizard** (Your deal → You → Checkout → Generating → Ready: 4 send-in-order emails + nearby dealer list).
- **Email scripts**: initial outreach, pushback, leverage, close, and F&I office script
- **Counteroffer generation**: Claude reads dealer reply and generates a follow-up
- **Google Sheets logging**: leads, deal packages, outreach, discovery searches, and alternative suggestions tracked automatically
- **Frontend (Showroom design system)**: Hanken Grotesk + navy/cyan + Heritage palette tokens, shared `Header`/`Footer` in `src/components/`, `lib/taxonomy` and `lib/trim` utilities, consistent visual language across landing, /discover, /listings/[vin], /build-emails/[vin], /dashboard. Legacy /intake and /result kept in tree but unlinked.
- **Pricing**: $50 flat fee — Stripe **not yet wired**; the `/build-emails/[vin]` wizard's Step 3 shows mock card fields with an "internal demo" banner and the Pay button just advances to the Generating step.
- **Deployment**: backend on **Render**, frontend on Vercel, custom domain `outthedoordeals.com` (Cloudflare DNS, DNS-only mode for Vercel)

---

## Data Flow

```
Landing page (Showroom hero + Where-to-start segmented toggle)
        ↓
Two tracks, both lead to the same search-results page:
  A) "I know what I want" — cascading make/model/trim/year/zip dropdowns
        → /api/taxonomy/{makes,models,trims} (24h server-cache + session-cache)
        → router.push("/discover?make=&model=&trim=&year=&zipCode=")
  B) "I'm still looking" — body type / budget / zip / new-or-used
        → builds NLP query string → /discover?q=<text>
        ↓
/discover  (unified search-results page)
  → Left sidebar: same cascading taxonomy dropdowns + price/mileage/year/condition/radius
  → POST /api/discovery/search → MarketCheckService.searchInventory
       — sort_by=dist asc, model→trim fallback when model term is actually a trim
       — year filter sent as CSV "2024,2025,2026" (year_min/year_max ignored by MarketCheck)
  → Logs to GoogleSheets DiscoverySearches tab
  → Card grid of CarListing results
        ↓
Click a card → /listings/{vin}
  → GET /api/listings/{vin} → MarketCheckService.getListingDetailByVin
       — active listing (/search/car/active?vin=) + NeoVIN spec decode
       — NeoVIN auth/decode failures fall through to empty specs map
  → Detail page: price + MSRP + savings, spec grid, features, dealer card, "Build my emails — $50"
        ↓
/build-emails/{vin}  (4-step wizard — Stripe not wired; mock Pay button)
  → Step 1: pay (cash/finance/lease) + timeline + trade-in + ZIP + target OTD
  → Step 2: name + email + phone
  → Step 3: mock card fields + "internal demo" banner
  → Step 4a: POST /api/leads (the wizard's "Pay" submits the lead in the background;
             the on-screen checklist is just a progress affordance)
POST /api/leads
        ↓
DealsResearchService.researchDeals(lead)
  → Claude: national incentives + regional deals + benchmark + lease/finance program
  → Returns DealContext
        ↓
AnthropicService.generateDealPackage(lead, dealContext)
  → Prompt branches on purchaseType (cash/finance/lease) and planTier
  → Scripts reference real incentives
  → Returns DealPackage (+ CallScript if Standard/Premium tier)
        ↓
GoogleSheetsService.saveLead + saveDealPackage
        ↓
/result (Showroom-skinned)
  → Incentives card, pricing targets, negotiation strategy
  → Email Scripts tab (initial → pushback → leverage → close → F&I)
  → Dealer contact list — fetched via /api/dealers using inventory-based search
    (dedupes dealers from CarListings that actually have the specific car)
  → "How did the deal go?" outcome capture → DealOutcomes Sheet tab
```

---

## Required API Keys

| Key | Used by | Status |
|-----|---------|--------|
| `ANTHROPIC_API_KEY` | DealsResearchService, AnthropicService, CarDiscoveryService | Live (Render) |
| `MARKETCHECK_API_KEY` | MarketCheckService — inventory search, single-listing lookup, NeoVIN specs, taxonomy facets | Live (Render); local dev in `~/.zshrc` |
| `GOOGLE_SHEETS_SPREADSHEET_ID` | GoogleSheetsService | Live |
| `GOOGLE_SERVICE_ACCOUNT_JSON` | GoogleSheetsService | Live |
| ~~`GOOGLE_PLACES_API_KEY`~~ | ~~DealerLookupService~~ | **Removed** — fully replaced by MarketCheck |
| ~~`MAIL_USERNAME` / `MAIL_PASSWORD`~~ | ~~EmailService (Gmail SMTP)~~ | **Removed** — backend email sending replaced by customer mailto links |
| `PRIVATE_LISTINGS_API_KEY` | PrivateListingService | TBD — data source not yet chosen for Phase 4 |
| `STRIPE_*` | Checkout webhook | **Not yet wired** — Phase 2 |
>
> **MarketCheck pricing (verified May 2026):**
> | Tier | Monthly flat fee | Calls/month | Radius limit |
> |------|-----------------|-------------|--------------|
> | Free | $0 | 500 | 100 miles |
> | Basic | $299 + data fees | 5,000 | 100 miles |
> | Standard | $749 + data fees | Unlimited | 500 miles |
> | Enterprise | Inquire | Unlimited | None |
>
> Per-call data fees (on top of flat fee): Inventory Search $0.002, Dealer API $0.0025, OEM Incentives $0.20.
>
> **For OTTD:** Free tier (500 calls/month) is viable for a limited MVP beta. Basic at $299/mo requires ~6 paid customers just to break even on the API cost — evaluate after initial traction before upgrading.

---

## Architecture Highlights

### Backend (Spring Boot 3.2.5, Java 21)

| Component | Purpose |
|-----------|---------|
| `MarketCheckService` | Inventory search + dealer dedup + listing-by-VIN + NeoVIN spec decode + taxonomy facets. Sole MarketCheck client. Annotates every `CarListing` via `PriceReadService` after mapping. |
| `PriceReadService` | Computes the **price read** on every `CarListing`: classifies `price − msrp` as `over` / `fair` / `under` (±$200 threshold) and writes `priceReadLabel` / `priceReadTone` / `priceReadDelta`. NeoVIN MSRP backfill happens in `getListingDetailByVin` before the second annotate pass. |
| `MarketCheckService.normalizeCondition` | Post-mapping override: any `CarListing` with `mileage < 200` is reclassified `new` regardless of MarketCheck's `car_type`. Demo cars, loaner returns, and dealer swaps regularly come back as "used" with single-digit odometers and shouldn't flash a "Used" pin in the UI. |
| `TaxonomyService` | Wraps `MarketCheckService.fetchFacet` with a `ConcurrentHashMap` cache (24h TTL) keyed by `makes` / `models:{make}` / `trims:{make}|{model}` / `years:{make}|{model}`. Replace with Redis when DB lands. |
| `TaxonomyController` | `GET /api/taxonomy/{makes,models,trims,years}` |
| `ListingsController` | `GET /api/listings/{vin}` returns `ListingDetail` (CarListing + NeoVIN specs map) |
| `DealerController` | `GET /api/dealers` — dealers that actually have the requested car in stock, derived by deduping `searchInventory` results |
| `SearchController` | `GET /api/search/preview` — counts via facet `dealer_id` |
| `DiscoveryController` | `POST /api/discovery/search` — filter or NLP mode |
| `RestTemplate` config | 5s connect, 45s read (Claude can be slow on cold starts) |
| `CarListingMapper` (MapStruct) | MarketCheck DTOs → `CarListing` (carries dealer name/phone/website/email) |

### Frontend (Next.js 14 App Router, Tailwind, Hanken Grotesk)

| Path | Role |
|------|------|
| `app/page.tsx` | Showroom landing (Hero + Deal Card demo + Playbook tabs + Math count-up + Heritage Where-to-start + Pricing + Footer) |
| `app/discover/page.tsx` | Unified search results (Showroom-app design): nowrap H1 + count, Sort select, sticky 300px filter rail on desktop / bottom-sheet modal on mobile (Filters button, ✕, Apply, backdrop, Esc to close), 2-col `.lcard` grid (1-col ≤680px). Every card carries a colored **price-read chip** computed by `PriceReadService`. |
| `app/listings/[vin]/page.tsx` | Detail page (Showroom-app design): gallery + sticky **deal card** (source chip, big blue price, MSRP, price-read banner, 2×2 facts grid, VIN row, "Build my emails — $50" CTA → `/build-emails/[vin]`), navy **"Your OutTheDoorDeals read"** panel (eyebrow + headline + paragraph + 3-row meter with cyan→blue bars), specs card, features + dealer panels, footnote. |
| `app/build-emails/[vin]/page.tsx` | **The $50 payoff flow** (Showroom-app handoff): 4-step wizard. Step 1 Your deal (Cash/Finance/Lease seg control + timeline + trade-in + ZIP + optional target OTD). Step 2 You (name + email + phone). Step 3 Checkout (mock card fields + included-items list — Stripe still deferred, internal-demo banner shown). Step 4a Generating (spinner + 4-item checklist; the real "done" signal is the `POST /api/leads` response, the checklist just paces user feedback). Step 4b Ready (email rail of 4 send-in-order emails mapped from `scriptInitialOutreach` / `scriptLeverageOffer` / `scriptPushback` / `scriptFinalClose`; mail card with hintbar + headers + [bracket] placeholders highlighted; Copy/Open-in-mail/Mark-as-sent + toast; nearby dealers list via `/api/dealers`). Mock payment per design — gate behind real Stripe before production. |
| `app/intake/page.tsx` | **Deprecated.** Legacy long-form intake; superseded by `app/build-emails/[vin]` but kept in tree until we're confident in the new flow. No production code links to it after this redesign. |
| `app/result/page.tsx` | **Deprecated.** Legacy deal-package + script viewer; the new wizard's Step 4b is its replacement. Kept in tree alongside `/intake`. |
| `app/dashboard/page.tsx` | Operator-only counteroffer + outreach |
| `components/Header.tsx` | Shared nav; `solid` variant for non-landing pages |
| `components/Footer.tsx` | Shared footer |
| `components/PricingModal.tsx` | **Unused after Showroom-app redesign.** The listing CTA now navigates straight to `/build-emails/[vin]`; the wizard's Step 3 is the confirmation surface. Component remains for now in case we re-introduce a lightweight confirmation step. |
| `lib/taxonomy.ts` | Session-cached thin client for `/api/taxonomy/*` — one round-trip per kind per browser session |
| `lib/trim.ts` | `trimStrings(value)` — recursive whitespace trim used at every form submit |

### Design system

- **Hanken Grotesk** via `next/font` (weights 400–900) on `<body>`.
- **Showroom palette** (CSS custom properties in `globals.css`): `--navy`, `--navy-2`, `--cyan`, `--blue`, `--blue-soft`, `--ink`, `--ink-2`, `--paper`, `--paper-2`, `--line`, `--green`, `--green-soft`.
- **Heritage palette** scoped to `#start.start-h` only: cream, racing-blue, gold.
- **Components as CSS classes** (`.btn-cyan`, `.deal`, `.pb-tab`, `.seg-btn`, etc.) — direct port of the design-handoff HTML so the markup stays readable.
- **Single breakpoint** at 920px collapses every multi-column grid on landing / intake / result. The Showroom-app screens add three more: **1000px** (filter rail → mobile bottom sheet on /discover, nav links hide, layout 1-col), **980px** (listing detail top stacks), **680px** (results grid → 1-col), **620px** (specs grid → 1-col).
- **Price-read chip** is brand-differentiating product surface, not boilerplate: amber for "over MSRP", green for "fair", blue for "below market" — computed server-side from listed price vs. MSRP.

### MarketCheck Integration Notes

These quirks bit us; document them so they don't bite again:

1. **`model=` is exact-match on the canonical model name.** "M340i" returns 0 because MarketCheck stores it as `model: "3 Series", trim: "M340i"`. Our fallback: query `model=` first; if 0 results AND no explicit `trim=` was set, retry the same term as `trim=`. The cascading dropdowns sidestep this by feeding the user normalized values.
2. **`year_min` / `year_max` are silently ignored** on `/v2/search/car/active`. The correct param is `year=`, which accepts a single value or CSV (`year=2024,2025,2026`). Hyphen ranges don't work. `MarketCheckService.yearParam(min, max)` enumerates the range as CSV, capped at a 25-year span.
3. **`price_max` / `miles_max` are silently ignored too.** The working syntax is `price_range=lo-hi` and `miles_range=0-hi`. `MarketCheckService.rangeParam(min, max)` builds the price string. Same pattern as year_min/year_max — assume any `*_max`/`*_min` is suspect and check the actual response before trusting it.
4. **Empty string filters break the entire query.** Sending `car_type=` (no value) makes MarketCheck return `num_found: null`. Every string filter goes through `hasText()` before being added to the query, never `!= null`.
5. **`/v2/dealers/car` can't filter by inventory** — dealer search is done by extracting unique dealers from inventory results (`searchDealersWithInventory`), sorted by distance so the dedup keeps the closest listing per dealer.
6. **Free tier** = 500 calls/month, 100-mile radius cap, 5 calls/sec. Taxonomy facets are cached 24h server-side and one-call-per-kind client-side to stay under quota.

---

## Roadmap

---

### Phase 1 — Car Discovery + MarketCheck Migration + Metric Capture Foundation  ✅ shipped
*Highest impact. Transforms OTTD from "help me negotiate" to "help me find and negotiate." Also lays the data foundation Phase 4 depends on.*

**Status: shipped 2026-06-06.** Both tracks (structured + NLP) now flow through `/discover` → `/listings/{vin}` → modal → `/intake`. Remaining Phase-1-scope item is **AI Alternative Suggestions** on the detail page — see ["Phase 1 leftovers"](#phase-1-leftovers-not-yet-shipped) below.

#### New User Journey

```
Landing page
  → Where-to-start segmented toggle:
    A) "I know what I want" → cascading make/model/trim/year/zip dropdowns
         → /discover?make=&model=&trim=&year=&zipCode= (structured filters prefilled)
    B) "I'm still looking" → body type / budget / zip / new-or-used
         → /discover?q=<built NLP string>
  → /discover (card grid + filter sidebar with cascading dropdowns)
  → /listings/{vin} (full detail + NeoVIN specs + dealer)
  → "Build my emails — $50" → /build-emails/{vin} (4-step wizard: Your deal → You → Checkout → Generating → Ready)
  → 4 send-in-order emails (Copy / Open-in-mail / Mark-as-sent) + nearby dealer list
```

#### Discovery Search — Two Modes

**Filter mode:**
- Car type (SUV / Sedan / Truck / Minivan / Coupe / Hatchback / Convertible)
- New or Used
- Price range, year range, max mileage
- Make (optional), zip code + radius (25 / 50 / 100 / nationwide)

**Text mode (NLP):**
- Input: "I want a used SUV under $20k, under 120k miles, good reliability"
- `CarDiscoveryService.parseNaturalLanguageQuery()` calls Claude → extracts `InventorySearchParams`
- Same MarketCheck inventory search runs for both modes

#### New Backend

| File | Purpose |
|------|---------|
| `service/MarketCheckService.java` | Dealer inventory + contact info — replaces `DealerLookupService` |
| `service/CarDiscoveryService.java` | NLP query parsing + AI alternative suggestions via Claude |
| `model/CarListing.java` | `vin, year, make, model, trim, condition, price, mileage, dealerId, dealerName, dealerDistance, listingUrl, imageUrl, daysOnMarket, source` |
| `model/InventorySearchParams.java` | `make, model, type, condition, minYear, maxYear, minPrice, maxPrice, maxMileage, zipCode, radiusMiles` |
| `controller/DiscoveryController.java` | `POST /api/discovery/search`, `GET /api/discovery/alternatives` |

#### Modified Backend

| File | Change |
|------|--------|
| `controller/DealerController.java` | Switch to `MarketCheckService` |
| `controller/SearchController.java` | Switch landing page preview to `MarketCheckService` |
| `resources/application.properties` | Add `marketcheck.api.key`, remove `google.places.api.key` |

#### New Frontend

| File | Purpose |
|------|---------|
| `app/discover/page.tsx` | Text/filter toggle, results grid, AI alternatives card |

#### Modified Frontend

| File | Change |
|------|--------|
| `app/page.tsx` | Split CTA: "I know what I want" vs "Help me find a car" |
| `app/intake/page.tsx` | Accept `vin` + `listingSource` pre-fill from discovery |

#### AI Alternative Suggestions

When a user selects a car:
- Claude checks the year/model for known reliability issues and price-to-value vs. alternatives
- Example: User selects 2012 Sienna → Claude suggests 2013 Odyssey with reasoning
- Shown as a dismissible card: "Before you proceed — consider these alternatives"

#### Metric Capture (Phase 5 data foundation — start here, not in Phase 5)

Phase 5 needs hundreds of labeled examples. That collection starts now. The earlier the data is captured, the more useful it is.

**Log to Google Sheets now, migrate to DB in Phase 2:**

| Event | What to capture | Why |
|-------|----------------|-----|
| Discovery search | NLP query + parsed params + result count | Train NLP parser |
| Alternative shown | Which shown, whether user accepted | Train recommendation model |
| Deal package generated | Full JSON (lead + context + package) | Core training corpus |
| Counteroffer chain | Script → dealer reply → counteroffer → reply | Negotiation transcripts |
| Deal outcome | Closed/walked/ongoing + final price | Success/failure labels |
| Dealer report | Hidden add-ons, pressure tactics, bait-and-switch | Dealer reputation data |

**Phase 1 implementation:** Add a "How did the deal go?" link in the result page footer → lightweight form (closed at $X / walked / still going). Log discovery queries and alternative selections alongside existing Sheets logging. No new infrastructure needed yet.

#### Phase 1 leftovers (not yet shipped)

- **AI Alternative Suggestions on the detail page.** Originally planned as a card on `/discover` after selecting a result; with the new two-page architecture this now belongs on `/listings/{vin}` (e.g., "Before you proceed — consider these 2 alternatives") via `CarDiscoveryService.suggestAlternatives`.
- **Image gallery and listing history** on the detail page. The deal-card thumbnails are wired (active state moves on click) but still show placeholders for indices 1–3; we surface one MarketCheck photo as index 0. MarketCheck also has `/v2/history/car/{vin}` (price changes, days on market over time) — useful for negotiation leverage on the detail page and would also feed the OTD-read panel's "sitting N days" tail more accurately.
- **NeoVIN tier confirmation.** We call NeoVIN defensively (failure → empty specs); confirm whether NeoVIN is included in our MarketCheck tier or counts toward separate quota.
- **Operator preview-on-results-page.** The landing page used to show "~X vehicles at Y dealers near Z" via `/api/search/preview`. The same call could badge the `/discover` results header.

---

### Phase 2 — User Accounts + Database + Stripe
*Required before paid tiers. Google Sheets is not viable once users exist.*

**Why Sheets breaks with accounts:** can't link users → purchases → deals relationally, no concurrent write safety, can't store auth state, no efficient queries.

**Database:** PostgreSQL — Railway has a managed Postgres add-on; keeps everything on one platform.

**Schema (initial):**
```
users          — id, email, name, google_oauth_id, created_at
purchases      — id, user_id, tier, stripe_payment_id, created_at
leads          — id, user_id, purchase_id, make, model, year, zip, purchase_type, created_at
deal_packages  — id, lead_id, full_json (JSONB), created_at
events         — id, lead_id, event_type, payload (JSONB), created_at   ← metric capture
dealer_reports — id, lead_id, dealer_name, add_ons, tactics, rating, created_at
```

**Auth:** Google OAuth (Sign in with Google) — no passwords, immediate trust signal.

**Stripe:** payment intent per purchase, webhook updates `purchases` table on confirmation.

**Migration from Sheets:** keep Sheets logging running in parallel as a safety net until first 50 purchases are validated in DB, then remove.

**New backend dependencies:**
- `spring-boot-starter-oauth2-client` (Google OAuth)
- `spring-boot-starter-data-jpa` + `postgresql` driver
- Stripe Java SDK

---

### Phase 3 — Call Scripts + Tiered Pricing
*Now enabled by the account and payment infrastructure from Phase 2.*

#### Call Scripts with Interactive Decision Tree

Added to the deal package alongside email scripts — customer picks their channel.

**New models:**

`CallScript.java`
```
String openingScript
List<CallNode> decisionTree
```

`CallNode.java`
```
String id
String prompt        // what the dealer might say
String yourResponse  // what the customer says back
List<CallNode> branches
String nodeType      // "opening" | "pushback" | "objection" | "close" | "win"
```

**`AnthropicService` additions:**
- `generateCallScript(LeadRequest, DealContext)` → `CallScript`
- Tree covers: opening price ask → "let me check with my manager" → MSRP objection → "how are you paying?" deflection → competing offer leverage → close

**Frontend — decision tree UI on `/result`:**
- Toggle: "Email Scripts" | "Call Script"
- Call Script tab: Start Here card → "What did they say?" branch buttons → next script + next branches → breadcrumb → Reset

#### Tiered Pricing

| Tier | Price | Includes |
|------|-------|----------|
| **Starter** | $29 | Email scripts (initial + pushback + close), dealer list |
| **Standard** | $50 | Starter + counteroffer support + call script |
| **Premium** | $79 | Standard + car discovery + AI alternatives + decision tree |

- `planTier` added to `LeadRequest`; `AnthropicService` scopes generation to tier
- Current $50 flat maps to Standard — no breaking change
- Stripe required before any tier goes live

---

### Phase 4 — Private Party + Enthusiast Search
*Expands beyond franchised dealerships. Build after Phase 1 is validated.*

> **Note:** Swoopa is consumer-facing with no public API — not usable. Private listing data source TBD before Phase 4 begins. Candidates to evaluate: MarketCheck FSBO endpoint (`/v2/search/car/fsbo/active`), AutoTempest API, or a direct scraping arrangement. Do not implement until a viable source is confirmed.

#### Private Party Listings

- `PrivateListingService.java` calls TBD data source → private seller listings
- Returns `List<CarListing>` with `source = "private"`, merged into discovery results
- Enthusiast mode: "Expand search nationwide" toggle, radius includes Canada
- Results flagged: "Listed privately — [X miles away]"

#### Private Party Deal Package

- `AnthropicService` detects `source = "private"` → different prompt branch
- Scripts cover: mechanical inspection contingency, title/lien check, KBB private party value baseline, payment safety (no wire transfers)
- No dealer contact info — scripts are direct buyer-to-seller emails/texts

---

### Phase 5 — Fine-Tuned LLM + Dealer Reputation Profiles
*Long-term. Do not build until 500+ deals are logged and a database exists.*

#### Gate Conditions

- Database live (requires auth — deferred separately)
- 500+ `DealerExperience` records collected from user feedback
- Claude API costs exceeding ~$500/month (justifies infrastructure investment)

#### Dealer Reputation Profiles

After a deal closes, prompt the user to report: hidden add-ons, pressure tactics, bait-and-switch.

`DealerProfile.java` aggregated from reports:
- `knownAddOns`: ["window tint $399", "security package $499"]
- `pressureTactics`: ["monthly payment focus", "4-square method"]
- `reputationScore`, `numberOfReports`

Injected into the Claude prompt: "This dealer has been reported for [X] — add specific warnings to the scripts."

#### Custom LLM

- Fine-tune Gemma 4 or Mistral on collected negotiation transcripts + outcomes
- Host via Together.ai or Replicate — no raw GPU infra until justified by cost
- Route deal research calls to the fine-tuned model; keep Claude Sonnet/Haiku for structured JSON generation
- Same concern as DeepSeek/Kimi: any Chinese-origin model requires a clear data privacy policy before handling user PII

---

## AI Model Cost Assessment

Each user session makes two Claude calls:
- **Call 1** — `DealsResearchService`: ~2,000 input + ~800 output tokens
- **Call 2** — `AnthropicService`: ~3,000 input + ~1,500 output tokens
- **Session total: ~5,000 input / ~2,300 output tokens**

> Prices as of April 2026. Verify at provider pricing pages before production decisions.

### Pricing Table

| Model | Input $/1M | Output $/1M | Cost/session |
|-------|-----------|------------|-------------|
| **Claude Sonnet 4.6** ← current | $3.00 | $15.00 | $0.050 |
| **Claude Haiku 4.5** | $1.00 | $5.00 | $0.017 |
| **GPT-4o** | $2.50 | $10.00 | $0.036 |
| **GPT-4o mini** | $0.15 | $0.60 | $0.002 |
| **Gemini 2.5 Pro** | $1.25 | $10.00 | $0.029 |
| **Gemini 2.5 Flash** | $0.30 | $2.50 | $0.007 |
| **Gemini 2.0 Flash** | $0.10 | $0.40 | $0.001 |
| **DeepSeek V4** | $0.30 | $0.50 | $0.003 |
| **Llama 4 (Groq)** | $0.11 | $0.34 | $0.001 |

> Gemini 2.5 Pro input pricing applies to prompts ≤200K tokens; $2.50/1M above that threshold (not relevant at OTTD's current session sizes). Gemini 2.0 Flash and 2.5 Flash pricing shown for non-thinking mode.

### Cost at Scale

| Sessions/month | Sonnet 4.6 | Haiku 4.5 | Gemini 2.5 Flash | Gemini 2.0 Flash | GPT-4o mini |
|---------------|-----------|-----------|-----------------|-----------------|-------------|
| 100 | $4.95 | $1.65 | $0.70 | $0.14 | $0.21 |
| 1,000 | $49.50 | $16.50 | $7.00 | $1.42 | $2.10 |
| 10,000 | $495 | $165 | $70 | $14 | $21 |

### Model Recommendation

| Stage | Model | Rationale |
|-------|-------|-----------|
| Development | Sonnet 4.6 | No change needed |
| Early production | Sonnet 4.6 | Quality matters most when validating |
| Scale (>5k/mo) | Haiku 4.5 for Call 2, Sonnet for Call 1 | JSON generation needs less reasoning than research |
| Cost-critical | DeepSeek V4 | ~94% cheaper; validate JSON reliability first |

A split model strategy (stronger model for deal research, cheaper for JSON generation) is the most practical cost lever without sacrificing output quality.

> **Data sovereignty note:** DeepSeek, Kimi K2.5, and other Chinese-origin models can be compelled to hand user data to Chinese authorities. OTTD collects PII at intake. Do not route user data to these APIs without a clear privacy policy in place.

---

## Deployment Strategy

**Current:** Render (backend) + Vercel (frontend), custom domain `outthedoordeals.com` (Cloudflare DNS, DNS-only mode so Vercel can manage SSL).

Backend URL: `https://outthedoordeals-backend.onrender.com`. Render's free tier sleeps after inactivity; first request after sleep can take 10–30s. `RestTemplate` read timeout is 45s to absorb cold starts. Pay the $7/mo Starter plan when actually serving users.

> Migrated off Railway after deploy. `railway.toml` may still be present in the repo — safe to remove next time we touch deploy config.

### Migration Path (when needed)

```
Now         → Render + Vercel (already works)
First users → Fly.io (easiest Docker migration, ~$0–5/mo always-on)
Growth      → Hetzner CAX11 VPS + Docker Compose (~$4/mo, best value)
Scale       → GCP Cloud Run min-instances=1 + Secret Manager
```

| Target | Effort | Notes |
|--------|--------|-------|
| Fly.io | ~2 hrs | `fly launch` + `fly secrets set` — one command deploy |
| Hetzner VPS | ~4–8 hrs | SSH + Docker Compose + Caddy for HTTPS |
| AWS App Runner | ~4 hrs | Easiest managed option on AWS |
| GCP Cloud Run | ~4 hrs | Best secret management via Secret Manager |

### Dockerfile (ready when needed)

Two-stage Maven build:
- **Stage 1** `maven:3.9.6-eclipse-temurin-21-alpine` — builds fat JAR
- **Stage 2** `eclipse-temurin:21-jre-alpine` — runs it (~200MB smaller than JDK image)

Key decisions:
- `service-account.json` is mounted at runtime via secrets — never copied into the image
- JVM flags: `-XX:+UseContainerSupport -XX:MaxRAMPercentage=75.0`
- `spring-dotenv` handles `.env` locally; in production env vars are injected directly
