# OutTheDoorDeals — Plan

> Living document. Updated as the plan evolves.
> Last updated: 2026-06-08

---

## Vision

OTTD owns the full car buying journey — from "I don't know what car I want" all the way through to a closed deal. The product is the start and finish line: discovery, comparison, AI-powered negotiation scripts, and follow-through until the customer drives away.

---

## Current State (Built & Working)

- **End-to-end flow**: structured "I know what I want" or NLP "I'm still looking" → `/discover` (filters + card grid) → `/listings/{vin}` (full detail + NeoVIN spec decode) → **`/build-emails/{vin}` 4-step wizard** (Your deal → You → Checkout → Generating → Ready: 4 send-in-order emails + nearby dealer list).
- **Two-phase Claude pipeline**: `DealsResearchService` pulls current incentives/benchmarks; `AnthropicService` generates the full `DealPackage` (4 negotiation emails surfaced on the wizard rail + an F&I-office script generated but not yet surfaced).
- **Purchase types**: cash, finance, lease — each with mode-specific pricing targets and scripts.
- **MarketCheck integration (Google Places fully removed)**: inventory, dealer info, single-listing lookup, NeoVIN specs, and taxonomy facets all come from MarketCheck. Quirks documented in [MarketCheck Integration Notes](#marketcheck-integration-notes).
- **Backend-owned taxonomy with caching**: `TaxonomyService` exposes `/api/taxonomy/{makes,models,trims,years}` backed by a `ConcurrentHashMap` cache (24h TTL). Every dropdown in the app reads from this. Migrate to Redis when DB lands.
- **Price-read on every listing**: `PriceReadService` annotates each `CarListing` with `priceReadLabel` / `priceReadTone` (`over` / `fair` / `under`) / `priceReadDelta` from `price − msrp`. NeoVIN MSRP backfill on the detail page before a second annotate pass.
- **Sub-200-mile listings reclassified as new**: `MarketCheckService.normalizeCondition` overrides MarketCheck's `car_type` for demo cars / loaner returns / dealer swaps that come back as "used" with single-digit odometers.
- **Counteroffer generation**: Claude reads a dealer reply and writes a follow-up (`/dashboard`).
- **Google Sheets logging**: leads, deal packages, outreach, and discovery searches all log automatically.
- **Frontend (Showroom design system)**: Hanken Grotesk + navy/cyan + Heritage palette tokens; shared `Header`/`Footer` in `src/components/`; `lib/taxonomy` + `lib/trim` utilities. Consistent visual language across landing, /discover, /listings/[vin], /build-emails/[vin], /dashboard.
- **Pricing**: $50 flat fee — Stripe **not yet wired**. Step 3 of the wizard shows mock card fields with an "internal demo" banner; the Pay button just advances to the Generating step.
- **Deployment**: backend on **Render**, frontend on Vercel, custom domain `outthedoordeals.com` (Cloudflare DNS, DNS-only mode so Vercel can manage SSL).

---

## Open Items (Near-Term)

Carried items not yet shipped. Listed roughly in order of value.

- **AI Alternative Suggestions on the detail page.** `CarDiscoveryService.suggestAlternatives` is built — needs UI on `/listings/{vin}` (e.g., "Before you proceed — consider these 2 alternatives").
- **Real Stripe checkout in Step 3 of the wizard.** Mock UI gates "Pay $50" today. Pre-req for any paid signup. Phase 2 dependency.
- **Image gallery + listing history.** Deal-card thumbnails are wired (active state moves on click) but we only surface MarketCheck's first photo. `/v2/history/car/{vin}` (price changes, days on market) would also sharpen the "sitting N days" tail on the OTD-read panel.
- **F&I-office script in the wizard rail.** Backend already generates `scriptFinanceOffice` for finance/lease purchases; surface as a conditional 5th rail item.
- **"How did the deal go?" outcome capture.** Lightweight form on the wizard's Ready view → DealOutcomes Sheet tab. Phase 5 training data starts here.
- **Preview-count badge on `/discover`.** Reuse `/api/search/preview` (facet `dealer_id`) to render "~X cars at Y dealers" near the H1.
- **NeoVIN tier confirmation.** We call NeoVIN defensively (failure → empty specs). Confirm whether it's included in our MarketCheck tier or counts toward separate quota.

---

## Data Flow

```
Landing page  (Showroom hero + Where-to-start segmented toggle)
        ↓
Two tracks, both land at /discover:
  A) "I know what I want" — cascading make/model/trim/year/zip dropdowns
        → /api/taxonomy/{makes,models,trims,years} (24h server-cache + session-cache)
        → router.push("/discover?make=&model=&trim=&year=&zipCode=")
  B) "I'm still looking" — body type / budget / zip / new-or-used
        → builds NLP query → /discover?q=<text>
        ↓
/discover  (sticky filter rail / mobile bottom-sheet + .lcard grid)
  → POST /api/discovery/search → MarketCheckService.searchInventory
       — sort_by=dist asc; model→trim fallback when model term is actually a trim
       — year as CSV "2024,2025,…"; price/miles as "lo-hi" ranges
       — PriceReadService annotates every CarListing
  → Logs to GoogleSheets DiscoverySearches tab
        ↓
Click a card → /listings/{vin}
  → GET /api/listings/{vin} → MarketCheckService.getListingDetailByVin
       — active listing (search/car/active?vin=) + NeoVIN spec decode
       — NeoVIN MSRP backfill → second PriceReadService.annotate pass
  → Hero gallery + sticky deal card (price + MSRP + price-read banner + 2×2 facts)
    + navy "Your OutTheDoorDeals read" panel + specs grid + dealer card.
    "Visit dealer site" deep-links to vdp_url (the actual car on the dealer site).
        ↓
"Build my emails — $50" → /build-emails/{vin}  (4-step wizard; mock Pay button)
  → Step 1 Your deal      (pay / timeline / trade-in / ZIP / target OTD)
  → Step 2 You            (name / email / phone)
  → Step 3 Checkout       (mock card fields + included-items list + demo banner)
  → Step 4a Generating    (spinner + 4-item checklist as POST /api/leads runs)
        ↓
POST /api/leads
        ↓
DealsResearchService.researchDeals(lead)
  → Claude: national incentives + regional deals + benchmark + lease/finance program
  → Returns DealContext
        ↓
AnthropicService.generateDealPackage(lead, dealContext)
  → Prompt branches on purchaseType (cash/finance/lease)
  → Returns DealPackage with 5 scripts (initial, leverage, pushback, close, F&I)
        ↓
GoogleSheetsService.saveLead + saveDealPackage
        ↓
  → Step 4b Ready  (rail of 4 emails: initial / leverage / pushback / close,
                    each with hintbar, [bracket] vars highlighted, BUYER substituted;
                    Copy / Open-in-mail / Mark-as-sent + toast.
                    Nearby dealers via GET /api/dealers below the rail.)
```

---

## Required API Keys

| Key | Used by | Status |
|-----|---------|--------|
| `ANTHROPIC_API_KEY` | `DealsResearchService`, `AnthropicService`, `CarDiscoveryService` | Live (Render) |
| `MARKETCHECK_API_KEY` | `MarketCheckService` — inventory, listings, NeoVIN specs, taxonomy facets | Live (Render); local dev in `~/.zshrc` |
| `GOOGLE_SHEETS_SPREADSHEET_ID` | `GoogleSheetsService` | Live |
| `GOOGLE_SERVICE_ACCOUNT_JSON` | `GoogleSheetsService` | Live |
| `STRIPE_*` | Checkout webhook | **Not yet wired** — Phase 2 |
| `PRIVATE_LISTINGS_API_KEY` | `PrivateListingService` | TBD — data source not chosen for Phase 4 |
| ~~`GOOGLE_PLACES_API_KEY`~~ | ~~`DealerLookupService`~~ | Removed — fully replaced by MarketCheck |
| ~~`MAIL_USERNAME` / `MAIL_PASSWORD`~~ | ~~`EmailService`~~ | Removed — emails send from the buyer's own inbox |

### MarketCheck pricing (verified May 2026)

| Tier | Monthly flat fee | Calls/month | Radius limit |
|------|-----------------|-------------|--------------|
| Free | $0 | 500 | 100 miles |
| Basic | $299 + data fees | 5,000 | 100 miles |
| Standard | $749 + data fees | Unlimited | 500 miles |
| Enterprise | Inquire | Unlimited | None |

Per-call data fees (on top of flat fee): Inventory Search $0.002, Dealer API $0.0025, OEM Incentives $0.20.

For OTTD: Free tier (500 calls/month) is viable for a limited MVP beta. Basic at $299/mo needs ~6 paid customers/month just to break even on the API — evaluate after initial traction before upgrading.

---

## Architecture Highlights

### Backend (Spring Boot 3.2.5, Java 21)

| Component | Purpose |
|-----------|---------|
| `MarketCheckService` | Sole MarketCheck client: inventory search, dealer dedup, listing-by-VIN, NeoVIN spec decode, taxonomy facets. After mapping, each `CarListing` is run through `normalizeCondition` (sub-200-mile → new) and `PriceReadService.annotate`. |
| `PriceReadService` | Classifies `price − msrp` as `over` / `fair` / `under` (±$200 threshold) and writes `priceReadLabel` / `priceReadTone` / `priceReadDelta` on `CarListing`. NeoVIN MSRP backfill in `getListingDetailByVin` triggers a re-annotate. |
| `TaxonomyService` | Wraps `MarketCheckService.fetchFacet` with a `ConcurrentHashMap` cache (24h TTL) keyed `makes` / `models:{make}` / `trims:{make}|{model}` / `years:{make}|{model}`. Migrate to Redis when DB lands. |
| `TaxonomyController` | `GET /api/taxonomy/{makes,models,trims,years}` |
| `ListingsController` | `GET /api/listings/{vin}` → `ListingDetail` (CarListing + NeoVIN specs map) |
| `DealerController` | `GET /api/dealers` — dealers actually carrying the requested car, derived from inventory dedup |
| `SearchController` | `GET /api/search/preview` — counts via the `dealer_id` facet |
| `DiscoveryController` | `POST /api/discovery/search` — filter or NLP mode |
| `LeadController` | `POST /api/leads` — fires the two-phase Claude pipeline and returns the `DealPackage` |
| `CarListingMapper` (MapStruct) | MarketCheck DTOs → `CarListing`. Maps MSRP, dealer name/phone/website/email, and `vdp_url` → `listingUrl` (deep link to the actual car on the dealer's site). |
| `RestTemplate` config | 5s connect, 45s read (Claude can be slow on cold starts) |

### Frontend (Next.js 14 App Router, Tailwind, Hanken Grotesk)

| Path | Role |
|------|------|
| `app/page.tsx` | Showroom landing (Hero + Deal Card demo + Playbook tabs + Math count-up + Heritage Where-to-start + Pricing + Footer). |
| `app/discover/page.tsx` | Search results. Nowrap H1 + count, Sort select, sticky 300px filter rail on desktop, bottom-sheet modal on ≤1000px (Filters button, ✕, Apply, backdrop, Esc). 2-col `.lcard` grid (1-col ≤680px). Every card carries a colored **price-read chip**. Removable filter chips. |
| `app/listings/[vin]/page.tsx` | Detail page. Gallery + sticky deal card (source chip, $46px blue price, MSRP, price-read banner, 2×2 facts, VIN row, **Build my emails — $50** CTA → `/build-emails/[vin]`), navy **"Your OutTheDoorDeals read"** panel (eyebrow + headline + paragraph + 3-row meter with cyan→blue bars), specs grid (2-col → 1-col ≤620px), features + dealer panels, footnote. "Visit dealer site" uses `vdp_url` (deep link) with `https://` prepended when the URL is a bare domain. |
| `app/build-emails/[vin]/page.tsx` | **The $50 payoff flow.** 4-step wizard. Step 1 Your deal (Cash/Finance/Lease segment + timeline + trade-in + ZIP + optional target OTD). Step 2 You (name/email/phone). Step 3 Checkout (mock card fields + included-items + internal-demo banner). Step 4a Generating (centered spinner + 4-item checklist; the real "done" signal is `POST /api/leads`). Step 4b Ready (rail of 4 send-in-order emails: initial → leverage → pushback → close; mail card with strategy hintbar, [bracket] negotiation vars highlighted, BUYER substituted; Copy / Open in mail / Mark-as-sent; nearby dealers from `/api/dealers`). |
| `app/dashboard/page.tsx` | Operator-only counteroffer + outreach. |
| `components/Header.tsx` | Shared nav; `solid` variant for non-landing pages. |
| `components/Footer.tsx` | Shared footer. |
| `lib/taxonomy.ts` | Session-cached client for `/api/taxonomy/*` — one round-trip per kind per browser session. |
| `lib/trim.ts` | `trimStrings(value)` — recursive whitespace trim used at every form submit. |

**Deprecated, still in tree** (no production code links to them; remove after the wizard is validated): `app/intake/page.tsx`, `app/result/page.tsx`, `components/PricingModal.tsx`.

### Design system

- **Hanken Grotesk** via `next/font` (weights 400–900) on `<body>`.
- **Showroom palette** (`globals.css` CSS custom properties): `--navy`, `--navy-2`, `--cyan`, `--blue`, `--blue-deep`, `--blue-soft`, `--ink`, `--ink-2`, `--muted`, `--paper`, `--paper-2`, `--paper-3`, `--line`, `--line-2`, `--green`, `--green-soft`, `--amber`, `--amber-soft`.
- **Heritage palette** scoped to `#start.start-h` only: cream, racing-blue, gold.
- **Components as CSS classes** (`.lcard`, `.deal-card`, `.otd`, `.stepper`, `.seg-pay`, `.mailcard`, `.rail` …) — direct port of the design-handoff HTML so markup stays readable.
- **Breakpoints**: 1000px (filter rail → mobile bottom sheet on /discover; nav links hide), 980px (listing detail top stacks), 920px (landing / wizard form grids → 1-col), 680px (results grid → 1-col), 620px (specs grid → 1-col), 380px (savings counter + deal-card price scale down).
- **Price-read chip** is product surface, not boilerplate: amber for "over MSRP", green for "fair", blue for "below market" — computed server-side from listed price vs. MSRP.

### MarketCheck Integration Notes

These quirks bit us; document them so they don't bite again:

1. **`model=` is exact-match on the canonical model name.** "M340i" returns 0 because MarketCheck stores it as `model: "3 Series", trim: "M340i"`. Fallback: query `model=` first; on 0 results AND no explicit `trim=`, retry the term as `trim=`. The cascading dropdowns sidestep this by feeding the user normalized values.
2. **`year_min` / `year_max` are silently ignored.** Use `year=` with a single value or CSV (`year=2024,2025,2026`). Hyphen ranges don't work. `MarketCheckService.yearParam` enumerates the inclusive range, capped at 25 years.
3. **`price_max` / `miles_max` are silently ignored too.** Use `price_range=lo-hi` and `miles_range=0-hi`. `MarketCheckService.rangeParam` builds them. Default assumption: any MarketCheck `*_min`/`*_max` is suspect — verify against the response.
4. **Empty-string filters break the entire query.** Sending `car_type=` (no value) returns `num_found: null`. Every string filter goes through `hasText()` before being added to the URL — never `!= null`.
5. **`/v2/dealers/car` can't filter by inventory** — dealer search is done by extracting unique dealers from inventory results (`searchDealersWithInventory`), sorted by distance so the dedup keeps the closest listing per dealer.
6. **`vdp_url` is the deep-listing link.** Maps to `CarListing.listingUrl`; "Visit dealer site" prefers it and falls back to the dealer homepage. Dealer URLs often arrive as bare domains (`toyotaofmckinney.com`) — prepend `https://` defensively on the frontend.
7. **Free tier** = 500 calls/month, 100-mile radius cap, 5 calls/sec. Taxonomy facets are cached 24h server-side and one-call-per-kind client-side to stay under quota.

---

## Roadmap

### Phase 1 — Discovery + MarketCheck Migration + Showroom Redesign  ✅ shipped

Shipped 2026-06-06 through 2026-06-08. The complete buyer flow (landing → discover → listing → build-emails wizard → 4 send-in-order emails + dealer list) is live in production on Render + Vercel. See [Current State](#current-state-built--working) and [Open Items](#open-items-near-term) for what shipped and what's still outstanding.

---

### Phase 2 — User Accounts + Database + Stripe
*Required before paid tiers. Google Sheets is not viable once users exist.*

**Why Sheets breaks with accounts:** can't link users → purchases → deals relationally, no concurrent write safety, can't store auth state, no efficient queries.

**Database:** PostgreSQL — Render has a managed Postgres add-on; keeps everything on one platform.

**Schema (initial):**
```
users          — id, email, name, google_oauth_id, created_at
purchases      — id, user_id, stripe_payment_id, amount_cents, created_at
leads          — id, user_id, purchase_id, vin, make, model, year, zip, purchase_type, created_at
deal_packages  — id, lead_id, full_json (JSONB), created_at
events         — id, lead_id, event_type, payload (JSONB), created_at   ← metric capture
dealer_reports — id, lead_id, dealer_name, add_ons, tactics, rating, created_at
```

**Auth:** Google OAuth (Sign in with Google) — no passwords, immediate trust signal.

**Stripe:** wire real checkout into the wizard's Step 3. Payment intent per purchase; webhook updates `purchases` and unlocks the Generating step (the deliverable view should not be reachable without a confirmed payment).

**Migration from Sheets:** keep Sheets logging running in parallel as a safety net until first 50 purchases are validated in DB, then remove.

**New backend dependencies:**
- `spring-boot-starter-oauth2-client` (Google OAuth)
- `spring-boot-starter-data-jpa` + `postgresql` driver
- Stripe Java SDK

---

### Phase 3 — Call Scripts + Tiered Pricing
*Enabled by the account and payment infrastructure from Phase 2.*

#### Call Scripts with Interactive Decision Tree

Added to the deal package alongside email scripts — customer picks their channel.

**New models:**
```
CallScript:  openingScript: String,  decisionTree: List<CallNode>
CallNode:    id: String,  prompt: String,  yourResponse: String,
             branches: List<CallNode>,  nodeType: "opening"|"pushback"|"objection"|"close"|"win"
```

**`AnthropicService` additions:**
- `generateCallScript(LeadRequest, DealContext)` → `CallScript`
- Tree covers: opening price ask → "let me check with my manager" → MSRP objection → "how are you paying?" deflection → competing-offer leverage → close

**Wizard UI:**
- Step 4b gets a Channel toggle: "Email Scripts" | "Call Script"
- Call Script tab: Start Here card → "What did they say?" branch buttons → next script + next branches → breadcrumb → Reset

#### Tiered Pricing

| Tier | Price | Includes |
|------|-------|----------|
| **Starter** | $29 | Email scripts (initial + pushback + close), dealer list |
| **Standard** | $50 | Starter + counteroffer support + call script |
| **Premium** | $79 | Standard + car discovery + AI alternatives + decision tree |

- `planTier` added to `LeadRequest`; `AnthropicService` scopes generation to tier
- Current $50 flat maps to Standard — no breaking change for existing flow
- Stripe required before any tier goes live

---

### Phase 4 — Private Party + Enthusiast Search
*Expands beyond franchised dealerships. Build after Phase 2 ships.*

> **Note:** Swoopa is consumer-facing with no public API — not usable. Private listing data source TBD. Candidates to evaluate: MarketCheck FSBO endpoint (`/v2/search/car/fsbo/active`), AutoTempest API, or a direct scraping arrangement. Do not implement until a viable source is confirmed.

- `PrivateListingService` calls TBD data source → private seller listings with `source = "private"`, merged into `/discover` results
- Enthusiast mode: "Expand search nationwide" toggle, radius includes Canada
- Cards flagged: "Listed privately — [X miles away]"
- `AnthropicService` detects `source = "private"` → different prompt branch. Scripts cover mechanical inspection contingency, title/lien check, KBB private party value baseline, payment safety (no wire transfers). No dealer contact — scripts are direct buyer-to-seller emails/texts.

---

### Phase 5 — Fine-Tuned LLM + Dealer Reputation Profiles
*Long-term. Do not build until the gate conditions are met.*

#### Gate Conditions

- Database live (requires auth — Phase 2)
- 500+ deal-outcome and dealer-report records collected
- Claude API costs exceeding ~$500/month (justifies infrastructure investment)

#### Dealer Reputation Profiles

After a deal closes, prompt the user to report: hidden add-ons, pressure tactics, bait-and-switch.

`DealerProfile` aggregated from reports:
- `knownAddOns`: ["window tint $399", "security package $499"]
- `pressureTactics`: ["monthly payment focus", "4-square method"]
- `reputationScore`, `numberOfReports`

Injected into the Claude prompt: "This dealer has been reported for [X] — add specific warnings to the scripts."

#### Custom LLM

- Fine-tune Gemma 4 or Mistral on collected negotiation transcripts + outcomes
- Host via Together.ai or Replicate — no raw GPU infra until justified by cost
- Route deal-research calls to the fine-tuned model; keep Claude Sonnet/Haiku for structured JSON generation
- Same data-sovereignty concern as DeepSeek / Kimi: any Chinese-origin model requires a clear privacy policy before handling user PII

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

A split-model strategy (stronger model for deal research, cheaper for JSON generation) is the most practical cost lever without sacrificing output quality.

> **Data sovereignty note:** DeepSeek, Kimi K2.5, and other Chinese-origin models can be compelled to hand user data to Chinese authorities. OTTD collects PII at intake. Do not route user data to these APIs without a clear privacy policy in place.

---

## Deployment

**Current:** Render (backend) + Vercel (frontend), custom domain `outthedoordeals.com` (Cloudflare DNS, DNS-only mode so Vercel can manage SSL).

Backend URL: `https://outthedoordeals-backend.onrender.com`. Render's free tier sleeps after inactivity; first request after sleep can take 10–30s. `RestTemplate` read timeout is 45s to absorb cold starts. Pay the $7/mo Starter plan when actually serving users.

### Migration path (when needed)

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
