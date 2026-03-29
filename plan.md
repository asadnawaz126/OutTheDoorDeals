# CarDealAI — Implementation Plan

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

### Cost Mitigation (Priority)

Highest-leverage action: cache `(make, zipCode)` → dealer list in the database with a 30-day TTL. Google Places ToS allows caching for performance — same zip + make would skip the API call entirely on repeat lookups. At moderate usage this could cut costs by 80%+.

---

## Known Gaps / Next Up

- No caching on dealer lookup — same zip + make hits Places API every time
- Email scraping will be blocked by some dealer sites; pattern fallback covers most
- Monitor Google Places usage once live — budget ~$0.50/session for dealer lookups
