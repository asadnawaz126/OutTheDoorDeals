# OutTheDoorDeals — Plan

> Living document. Updated as the plan evolves.
> Last updated: 2026-05-17

---

## Vision

OTTD owns the full car buying journey — from "I don't know what car I want" all the way through to a closed deal. The product is the start and finish line: discovery, comparison, AI-powered negotiation scripts, and follow-through until the customer drives away.

---

## Current State (Built & Working)

- **Two-phase Claude pipeline**: Phase 1 researches current incentives/benchmarks (`DealsResearchService`), Phase 2 generates the full negotiation package (`AnthropicService`)
- **Purchase types**: cash, finance, and lease — each with mode-specific pricing targets and scripts
- **Dealer lookup**: finds dealers near a zip code, scrapes internet sales emails (`DealerLookupService` via Google Places — being replaced by MarketCheck)
- **Email scripts**: initial outreach, pushback, leverage, close, and F&I office script
- **Counteroffer generation**: Claude reads dealer reply and generates a follow-up
- **Google Sheets logging**: leads, deal packages, and outreach tracked automatically
- **Frontend**: landing page with interactive search preview, intake form, result page with scripts + dealer contact list, operator dashboard
- **Pricing**: $50 flat fee (Standard tier) — Stripe not yet integrated
- **Deployment**: backend on Railway, frontend on Vercel

---

## Data Flow

```
Landing page (discovery or direct)
        ↓
Two tracks:
  A) "I know what I want" → intake form
  B) "Help me find a car" → /discover (Phase 1 feature)
        ↓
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
Result page
  → Incentives card, pricing targets, negotiation strategy
  → Email Scripts tab (initial → pushback → leverage → close → F&I)
  → Call Script tab with decision tree (Phase 2 feature)
  → Dealer contact list (mailto links — customer sends themselves)
```

---

## Required API Keys

| Key | Used by | Status |
|-----|---------|--------|
| `ANTHROPIC_API_KEY` | DealsResearchService, AnthropicService, CarDiscoveryService | Live |
| `MARKETCHECK_API_KEY` | MarketCheckService (replaces Google Places) | Needed for Phase 1 |
| `GOOGLE_SHEETS_SPREADSHEET_ID` | GoogleSheetsService | Live |
| `GOOGLE_SERVICE_ACCOUNT_JSON` | GoogleSheetsService | Live |
| ~~`MAIL_USERNAME` / `MAIL_PASSWORD`~~ | ~~EmailService (Gmail SMTP)~~ | **Remove** — backend email sending replaced by customer mailto links |
| `PRIVATE_LISTINGS_API_KEY` | PrivateListingService | TBD — data source not yet chosen for Phase 4 |

> Google Places API is being retired from this project in Phase 1. MarketCheck provides dealer contact info, inventory data, and pricing — all in one API.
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

## Roadmap

---

### Phase 1 — Car Discovery + MarketCheck Migration + Metric Capture Foundation
*Highest impact. Transforms OTTD from "help me negotiate" to "help me find and negotiate." Also lays the data foundation Phase 4 depends on.*

#### New User Journey

```
Landing page
  → Two tracks:
    A) "I know what I want" → current intake flow (unchanged)
    B) "Help me find a car" → /discover
         → Text search OR filter search
         → Results grid (real inventory from MarketCheck)
         → AI alternative suggestions
         → Select a car → pre-fills intake → deal package → scripts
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

**Current:** Railway (backend) + Vercel (frontend). Already configured — `railway.toml` points to `backend/`.

Railway free tier sleeps after inactivity. Pay the $5/mo Hobby plan when demoing to avoid cold starts.

### Migration Path (when needed)

```
Now         → Railway + Vercel (already works)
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
