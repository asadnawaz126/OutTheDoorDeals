# OutTheDoorDeals — Implementation Plan

> Living document. Update as the plan evolves.
> Last updated: 2026-03-28

---

## Status: Implemented ✓

All items below have been built and compile clean (Java 21 / Next.js).

---

## What Was Built

### 1. Deal-Aware Two-Phase Pipeline

Before generating a negotiation package, the app now runs a research phase that pulls real, current deal intelligence from Claude.

**Phase 1 — `DealsResearchService`** (new)
Calls Claude to research three tiers for the vehicle + region + purchase type:

| Tier | Content |
|------|---------|
| National incentives | Manufacturer's official APR, cash back, lease specials this month |
| Regional dealer deals | What local dealers in the customer's area are advertising |
| Market benchmark | What buyers/brokers in the region are actually achieving (read-only — brokers never recommended) |

For **lease**: also pulls money factor, residual %, acquisition fee, advertised payment program.
For **finance**: also pulls subvented APR, credit tier required, whether it conflicts with cash back.

**Phase 2 — `AnthropicService`** (updated)
Receives `DealContext` from Phase 1. Prompt branches by `purchaseType`. Scripts reference specific incentives found.

---

### 2. Purchase Type Support (cash / finance / lease)

**`LeadRequest`** new fields: `purchaseType`, `creditScoreTier`, `loanTermMonths`, `leaseTermMonths`, `preferredMileage`

**`DealPackage`** new fields:
- All modes: `purchaseType`, `dealContext`
- Finance: `targetApr`, `maxAcceptableApr`, `aprRationale`, `scriptFinanceOffice`
- Lease: `targetCapCost`, `targetMonthlyPayment`, `maxMoneyFactor`, `residualPercent`, `acquisitionFee`, `scriptFinanceOffice`

**Negotiation strategy by mode:**

| Mode | Primary lever | Key insight |
|------|--------------|-------------|
| Cash | OTD price | Deflect "what monthly payment?" — keep focus on price |
| Finance | Price first, APR second | Lock subvented manufacturer rate before discussing price |
| Lease | Cap cost (= selling price) | Negotiate as if paying cash; never discuss monthly payment on the floor |

---

### 3. Dealer Discovery & Outreach (Google Places API)

Previously the user had to supply dealer emails manually. Now:

**`DealerLookupService`** (new)
1. Google Places Text Search — finds franchised dealers near the customer's zip
2. Google Places Details — fetches name, address, phone, website, rating per dealer
3. Email discovery — scrapes dealer contact pages for `mailto:` links matching internet sales patterns; falls back to `internet@domain.com` if not found

**`DealerController`** (new)
`GET /api/dealers?make=Toyota&zipCode=07030&maxResults=20`

**Frontend result page** — "Send Outreach to Dealers" section:
- One click to load nearby dealers
- Checkboxes with editable email fields (badges: `verified` / `pattern` / `no email`)
- Dealers with emails auto-selected
- "Send Script 1 to N Dealers" button → calls `POST /api/negotiation/outreach`

---

## Data Models

```
DealContext
  ├── nationalIncentives: List<String>
  ├── regionalDeals: List<String>
  ├── marketBenchmark: String
  ├── stackableIncentives: List<String>
  ├── leaseProgram: LeaseProgram (nullable)
  │     ├── moneyFactor, residualPercent, acquisitionFee
  │     ├── advertisedPayment, termMonths, annualMiles, notes
  ├── financeProgram: FinanceProgram (nullable)
  │     ├── advertisedApr, advertisedTermMonths
  │     ├── creditTierRequired, mutuallyExclusiveWithCashBack, notes
  ├── researchSummary: String
  └── researchedAt: String (ISO-8601)

Dealer
  ├── placeId, name, address, phone, website
  ├── email, emailSource (scraped | pattern | not_found)
  └── rating, userRatingsTotal
```

---

## Full File Inventory

### Created
| File | Purpose |
|------|---------|
| `backend/.../model/DealContext.java` | Deal research output model |
| `backend/.../model/LeaseProgram.java` | Lease money factor / residual data |
| `backend/.../model/FinanceProgram.java` | Finance APR program data |
| `backend/.../model/Dealer.java` | Dealership with discovered email |
| `backend/.../service/DealsResearchService.java` | Phase 1: Claude deal research |
| `backend/.../service/DealerLookupService.java` | Google Places + email scraping |
| `backend/.../controller/DealerController.java` | `GET /api/dealers` endpoint |

### Modified
| File | Change |
|------|--------|
| `backend/.../model/LeadRequest.java` | + purchaseType, creditScoreTier, loanTermMonths, leaseTermMonths, preferredMileage |
| `backend/.../model/DealPackage.java` | + dealContext, mode-specific fields, scriptFinanceOffice |
| `backend/.../service/AnthropicService.java` | Accepts DealContext; prompt branches by purchaseType |
| `backend/.../controller/LeadController.java` | Calls DealsResearchService before AnthropicService |
| `backend/.../resources/application.properties` | + google.places.api.key |
| `frontend/src/app/intake/page.tsx` | Purchase type selector + lease/finance sub-fields; saves leadMeta to sessionStorage |
| `frontend/src/app/result/page.tsx` | IncentivesCard, FinanceTargetsCard, LeaseTargetsCard, DealerOutreachSection |
| `frontend/next.config.js` | Fix API rewrite fallback (was crashing build when env var unset) |

---

## Full Data Flow

```
User submits intake form
        ↓
POST /api/leads
        ↓
DealsResearchService.researchDeals(lead)
  → Claude: national + regional + benchmark + lease/finance program
  → Returns DealContext
        ↓
AnthropicService.generateDealPackage(lead, dealContext)
  → Prompt branches on purchaseType (cash/finance/lease)
  → Scripts reference real incentives
  → Returns DealPackage
        ↓
GoogleSheetsService.saveLead + saveDealPackage
        ↓
Frontend result page
  → "Current Incentives Found" card
  → Finance or Lease targets card (mode-specific)
  → "Send Outreach to Dealers" section
       ↓ user clicks "Find Dealers"
       GET /api/dealers?make=...&zipCode=...
         → Places Text Search → Details → email discovery
       ↓ user selects dealers, clicks Send
       POST /api/negotiation/outreach
  → Email scripts (Scripts 1–5)
  → Red flags + pro tips
```

---

## Required API Keys

| Key | Where to set | Used by |
|-----|-------------|---------|
| `ANTHROPIC_API_KEY` | `application.properties` / env | DealsResearchService, AnthropicService |
| `GOOGLE_PLACES_API_KEY` | `application.properties` / env | DealerLookupService |
| `GOOGLE_SHEETS_SPREADSHEET_ID` | `application.properties` / env | GoogleSheetsService |
| `GOOGLE_SERVICE_ACCOUNT_JSON` | `backend/src/main/resources/service-account.json` | GoogleSheetsService |

Enable in Google Cloud Console: **Places API** (for dealer lookup) + **Google Sheets API** (for deal tracking).

---

## Verification

1. `mvn spring-boot:run` + `npm run dev`
2. **Cash**: Submit 2025 Toyota Camry, zip 07030 (NJ) — verify `dealContext` populated, OTD-focused scripts
3. **Lease**: Same car, 36mo/12k — verify `leaseProgram` has MF + residual, `targetMonthlyPayment` present, scripts expose MF markup
4. **Finance**: Same car, good credit, 60mo — verify `financeProgram` has subvented APR, scripts separate price from APR negotiation
5. **Regional diff**: Same car, zip 75034 (TX) — verify `marketBenchmark` differs from NJ
6. **Dealer lookup**: On result page, click "Find Toyota Dealers Near 07030" — verify list loads with emails, send Script 1

---

## Google Places API — Pricing & Alternatives

> **Important:** Google eliminated the $200/month free credit in March 2025. All usage is now pay-as-you-go.

### Current Pricing (as of March 2025)

| Call | Price per 1,000 requests |
|------|--------------------------|
| Text Search (find dealers by make + zip) | $32 |
| Place Details (name, address, phone, website) | $20–$32 |
| **Per dealer lookup session (≈ 1 Text Search + ~5 Details)** | **~$0.43–$0.67** |
| Monthly break-even at $50 budget | ~75–115 sessions |

Free tier: first $200/year (~10,000 events/month) — approximately 450–500 full dealer lookup sessions before any charges.

### Alternatives Evaluated

| Provider | Free Tier | Phone/Website | Verdict |
|----------|-----------|---------------|---------|
| **Mapbox** | 100,000 req/mo | ❌ Details API private preview | **Ruled out** — see decision record below |
| **HERE** | 30,000 req/mo | ✅ Yes | Viable future fallback |
| **OpenStreetMap / Overpass** | Free forever | ❌ No | Not viable — community data too inconsistent for dealerships |
| **Foursquare Places** | 10,000 req/mo | ✅ Yes | Viable but low free ceiling |
| **TomTom** | 2,500 req/day | ✅ Yes | Low free ceiling |
| **Yelp Fusion** | Trial only | ❌ | Not viable for production |

### Decision: Retain Google Places

**Mapbox was evaluated and rejected.** The Mapbox Search Box API does not return phone numbers or website URLs — those require the Mapbox Details API, which is in **private preview with no public release date**.

`DealerLookupService` depends on the `website` field from Place Details to scrape for internet sales email addresses. Without it, email discovery degrades to guessing a domain from the dealer name (e.g. "Cherry Hill Toyota" → `cherryhilltoyota.com`) — a brittle heuristic that fails on AutoNation/Hendrick franchise groups and any dealer whose domain doesn't match their display name.

**Sticking with Google Places.** The ~$0.50/session cost is acceptable at low volume. The best cost control available is implementing a `(make, zipCode)` cache with a 30-day TTL (see Known Gaps).

**Revisit Mapbox when Details API goes public.** Once the Mapbox Details API is publicly available and confirmed to return phone + website for POIs, it should be re-evaluated. The migration would be isolated to `DealerLookupService.java` — no model or frontend changes required if the same fields are populated. The 100k/month free tier + legal caching (`permanent=true`) would make it significantly cheaper at scale than Google Places.

### Cost Mitigation (Priority — Google Places)

Highest-leverage action: cache `(make, zipCode)` → dealer list in the database with a 30-day TTL. Google Places ToS allows caching for performance — same zip + make would skip the API call entirely on repeat lookups. At moderate usage this could cut costs by 80%+.

---

---

## AI Model Cost Assessment

Each user session makes two Claude calls:
- **Call 1** — `DealsResearchService`: ~2,000 input + ~800 output tokens
- **Call 2** — `AnthropicService`: ~3,000 input + ~1,500 output tokens
- **Session total: ~5,000 input / ~2,300 output tokens**

> Prices as of April 2026. Verify at provider pricing pages before production decisions.

### Pricing Table

| Model | Input $/1M | Output $/1M | Context | Cost/session | Free tier |
|-------|-----------|------------|---------|-------------|-----------|
| **Claude Opus 4.6** | $5.00 | $25.00 | 1M | $0.083 | No |
| **Claude Sonnet 4.6** ← current | $3.00 | $15.00 | 1M | $0.050 | No |
| **Claude Haiku 4.5** | $1.00 | $5.00 | 200k | $0.017 | No |
| **GPT-4o** | $2.50 | $10.00 | 128k | $0.036 | No |
| **GPT-4o mini** | $0.15 | $0.60 | 128k | $0.002 | No |
| **o3** | $2.00 | $8.00 | 128k | $0.028 | No |
| **o4-mini** | $1.10 | $4.40 | 128k | $0.016 | No |
| **Gemini 2.5 Pro** | $1.25 | $10.00 | 1M | $0.029 | Limited |
| **Gemini 2.5 Flash** | $0.30 | $2.50 | 1M | $0.007 | Limited |
| **Gemini 2.0 Flash** ⚠ | $0.10 | $0.40 | 1M | $0.001 | Limited |
| **Llama 4 (Groq)** | $0.11 | $0.34 | 128k | $0.001 | No |
| **Mistral Large 3** | $2.00 | $6.00 | 32k | $0.024 | No |
| **Mistral Small 3.1** | $0.10 | $0.30 | 32k | $0.001 | Yes |
| **DeepSeek V4** | $0.30 | $0.50 | 128k | $0.003 | Limited |
| **DeepSeek R1** | $0.55 | $2.00 | 64k | $0.007 | Limited |
| **Kimi K2.5 (official)** | $0.60 | $3.00 | 260k | $0.010 | Limited |
| **Kimi K2.5 (OpenRouter)** | $0.38 | $1.72 | 260k | $0.006 | Limited |

⚠ Gemini 2.0 Flash deprecates June 1, 2026.

### Cost at Scale

| Sessions/month | Sonnet 4.6 (current) | Haiku 4.5 | GPT-4o mini | DeepSeek V4 | Llama 4 (Groq) |
|---------------|---------------------|-----------|-------------|-------------|----------------|
| 100 | $4.95 | $1.65 | $0.21 | $0.27 | $0.13 |
| 1,000 | $49.50 | $16.50 | $2.10 | $2.65 | $1.30 |
| 10,000 | $495 | $165 | $21 | $26.50 | $13 |

### Quality Notes Relevant to This App

Both Claude calls require **reliable structured JSON output** and **real-world reasoning** (deal research + negotiation script writing). This rules out the cheapest models for production:

- **GPT-4o mini / Mistral Small / Gemini 2.0 Flash**: Adequate for simple tasks but prone to JSON formatting errors and shallow deal reasoning at these prompt complexities.
- **DeepSeek V4**: Strong reasoning-per-dollar; viable alternative if Anthropic costs become a concern. Data routes through DeepSeek servers (China) — consider data privacy implications.
- **DeepSeek R1**: Better reasoning than V4 but slower; good fit for the research call, overkill for JSON generation.
- **Llama 4 via Groq**: Fastest inference; open weights; good reasoning but slightly behind frontier models on complex instruction following. Worth A/B testing at scale.
- **Haiku 4.5**: Best cost-quality tradeoff within Anthropic. Would trade some script quality for a 66% cost reduction vs Sonnet.
- **Sonnet 4.6** (current): Best overall fit — frontier reasoning, reliable JSON, fast enough for interactive use.
- **Kimi K2.5**: Strong benchmarks (especially agentic/tool-use), 260k context window, ~88% cheaper than Sonnet via OpenRouter. **Not recommended via any hosted API** — see data sovereignty note below.

#### Kimi K2.5 — Data Sovereignty Warning

Kimi K2.5 is made by Moonshot AI, a Chinese company. Under China's National Intelligence Law (Article 7), Moonshot AI can be compelled to hand over data to Chinese authorities without notifying users. OutTheDoorDeals collects PII at intake (name, email, phone, budget, zip) which flows directly into prompt context — sending this to Kimi's API is a liability.

| Route | Data stays in US? | Moonshot access risk |
|-------|------------------|---------------------|
| `platform.kimi.ai` direct | No | High |
| OpenRouter / Together.ai / Fireworks | Yes (inference only) | Moderate — governed by provider's Moonshot agreement |
| Self-hosted open weights on own infra | Yes | Low — no API call to Moonshot |

**Verdict:** Do not use Kimi K2.5 via any hosted API until a clear data privacy policy is in place for the product. Self-hosting the open-source weights is viable at scale if cost savings justify the infra overhead. The same concern applies to DeepSeek.

### Recommendation

| Stage | Recommendation | Rationale |
|-------|---------------|-----------|
| Development | Sonnet 4.6 (current) | No change needed |
| Early production | Sonnet 4.6 | Quality matters most when validating product |
| Scale (>5k sessions/mo) | Haiku 4.5 for Call 2, Sonnet for Call 1 | JSON generation (Call 2) needs less reasoning than research (Call 1) |
| Cost-critical scale | DeepSeek V4 | ~94% cheaper than Sonnet; re-evaluate JSON reliability in testing |

A **split model strategy** (stronger model for deal research, cheaper for JSON generation) is the most practical cost lever without sacrificing output quality.

---

## Known Gaps / Next Up

- No caching on dealer lookup — same zip + make hits Places API every time
- Email scraping will be blocked by some dealer sites; pattern fallback covers most
- Monitor Google Places usage once live — budget ~$0.50/session for dealer lookups

---

## Deployment Strategy

> Last updated: 2026-04-04

### Should you move off Railway right now?

**No. Stick with Railway for now.**

The error encountered (Railpack couldn't detect the build) was a misconfiguration — Railway was pointed at the repo root instead of `backend/`. That's now fixed via `railway.toml`. There is no fundamental Railway limitation blocking this project.

Switching infrastructure mid-build is a form of yak-shaving. The app has no paying users yet, no SLA requirements, and no database to migrate. The time is better spent on product.

**Move to a more controlled setup when:**
- You have paying users or need guaranteed uptime (Railway free tier sleeps after inactivity)
- You hit Railway's egress or compute limits
- You want a custom domain with proper SSL on the backend
- Monthly Railway cost exceeds ~$10 and you want better value

---

### When you do migrate: how hard is it?

The app has no database and no stateful infrastructure — just a JAR + env vars + one JSON file (`service-account.json`). This makes migration straightforward.

| Target | Effort | What's involved |
|--------|--------|-----------------|
| **VPS (Hetzner/DigitalOcean)** | Low–Medium (~4–8 hrs one-time) | Write a Dockerfile, SSH into server, install Docker, run `docker compose up -d`. Set up Caddy or Nginx for HTTPS. |
| **Fly.io** | Low (~2 hrs) | Write a Dockerfile, `fly launch`, `fly secrets set` for each env var, `fly secrets set` for `service-account.json` file mount. Deploy in one command. |
| **AWS / GCP / Azure** | Medium–High (~1–2 days) | More moving parts: container registry, IAM roles, networking config, load balancer. Overkill until you need it. |

The migration path from Railway to any of these is the same: **write one Dockerfile for the backend** (already designed — see below), push to the new host. No code changes required.

---

### Cloud provider cost analysis (if/when you move)

Assumptions: Spring Boot backend, ~512MB RAM, low-to-moderate traffic, always-on (no cold starts).

#### AWS

| Service | Config | Monthly cost | Notes |
|---------|--------|-------------|-------|
| EC2 t3.micro | 1 vCPU, 1GB RAM | $8.35 | Free tier for 12 months; after that, cheapest always-on option |
| App Runner | 0.25 vCPU, 512MB | ~$5–8 | Fully managed, Docker-in = URL-out. Auto-scales. Cold starts possible at scale-to-zero. |
| ECS Fargate | 0.25 vCPU, 512MB | ~$12–15 | More control than App Runner, more setup. |
| EC2 + ALB | Any size | +$16–20/mo | Load balancer alone adds $16/mo — overkill for single-instance. |

**AWS verdict:** App Runner is the easiest Docker deployment path on AWS. EC2 t3.micro is cheapest after free tier. Neither is a strong fit at this scale vs simpler options.

#### GCP

| Service | Config | Monthly cost | Notes |
|---------|--------|-------------|-------|
| Compute Engine e2-micro | 0.25 vCPU, 1GB RAM | **Free** (1 instance, US regions only) | Only one free e2-micro per account. Adequate for low traffic but constrained RAM for Spring Boot. |
| Cloud Run (min-instances=0) | 1 vCPU, 512MB | ~$0–1 + cold starts | Scales to zero = cold starts (~15–30s on JVM). Unacceptable for interactive use without min-instances. |
| Cloud Run (min-instances=1) | 1 vCPU, 512MB | ~$8–12 | Eliminates cold starts. Good Docker deployment, excellent secret management via Secret Manager. |
| Compute Engine e2-small | 0.5 vCPU, 2GB RAM | ~$12 | More headroom than e2-micro. |

**GCP verdict:** The free e2-micro is genuinely compelling if RAM is sufficient (Spring Boot often needs 400–500MB at runtime). Cloud Run with `min-instances=1` is a strong option if you want serverless-style deployment without cold starts. GCP Secret Manager handles `service-account.json` cleanly via volume mounts.

#### Azure

| Service | Config | Monthly cost | Notes |
|---------|--------|-------------|-------|
| Container Apps | 0.25 vCPU, 512MB | ~$4–8 | Docker-native, scales to zero (same cold-start caveat as Cloud Run). |
| App Service B1 | 1 vCPU, 1.75GB RAM | $13.14 | Always-on, no cold starts. More RAM than GCP e2-micro. |
| App Service F1 | Shared, 1GB | Free | CPU-throttled, not suitable for production. |

**Azure verdict:** App Service B1 is the most straightforward always-on option. More expensive than GCP/Hetzner equivalents and adds Azure-specific complexity without clear benefit for this project.

#### Simple VPS (not a big-3 cloud)

| Provider | Config | Monthly cost | Notes |
|----------|--------|-------------|-------|
| **Hetzner CAX11** | 2 vCPU ARM, 4GB RAM | €3.79 (~$4) | Best raw value. SSH in, Docker Compose, done. You manage OS updates. |
| **DigitalOcean Basic Droplet** | 1 vCPU, 1GB RAM | $6 | Good docs, simple interface. |
| **Fly.io (shared CPU)** | 1 shared vCPU, 256MB | Free / ~$2–5 | Docker-native, `fly deploy` is one command. Free tier fits this app at low traffic. |

---

### Recommended path forward

```
Now          → Railway (already works, zero distraction)
First users  → Fly.io (easiest Docker migration, always-on, ~$0–5/mo)
Growth       → Hetzner VPS with Docker Compose (best cost/control ratio)
Scale        → GCP Cloud Run min-instances=1 + Secret Manager (if you need autoscaling)
```

Frontend stays on **Vercel** at every stage (free, zero-config for Next.js).

---

### Dockerfile (ready when needed)

When you're ready to containerize, the backend Dockerfile is a two-stage Maven build:

**Stage 1** — `maven:3.9.6-eclipse-temurin-21-alpine`: build the fat JAR
**Stage 2** — `eclipse-temurin:21-jre-alpine`: run it (JRE only, ~200MB smaller than JDK image)

Key decisions:
- `service-account.json` is **not** copied into the image — it is mounted at runtime via secrets
- `application.properties` gains a new override: `google.sheets.credentials-path=${GOOGLE_SHEETS_CREDENTIALS_PATH:classpath:service-account.json}` so the path can be set via env var in containers while still resolving from the classpath locally
- JVM flags: `-XX:+UseContainerSupport -XX:MaxRAMPercentage=75.0` to respect container memory limits
- `spring-dotenv` (already in `pom.xml`) handles `.env` locally; in production, env vars are injected directly and the `.env` file simply isn't present
