# OutTheDoorDeals

> AI-powered car deal negotiation service. Customers submit what they want, you negotiate on their behalf using Claude-generated scripts and pricing analysis.

---

## Project Structure

```
outthedoordeals/
├── PREREQUISITES.md          ← Start here — install everything first
├── backend/                  ← Spring Boot (Java 21) — AI, email, Sheets
│   ├── pom.xml
│   └── src/main/java/com/outthedoordeals/
│       ├── OutTheDoorDealsApplication.java
│       ├── config/
│       │   ├── AppConfig.java        (RestTemplate, ObjectMapper beans)
│       │   └── CorsConfig.java       (allows Next.js frontend)
│       ├── controller/
│       │   ├── LeadController.java   (POST /api/leads)
│       │   └── NegotiationController.java (outreach + counteroffer)
│       ├── model/
│       │   ├── LeadRequest.java      (intake form data)
│       │   ├── DealPackage.java      (Claude's output)
│       │   └── DealerOutreachRequest.java
│       └── service/
│           ├── AnthropicService.java  (Claude API calls)
│           ├── EmailService.java      (Gmail SMTP outreach)
│           └── GoogleSheetsService.java (deal tracking)
└── frontend/                 ← Next.js + Tailwind
    └── src/app/
        ├── page.tsx           ← Landing page
        ├── intake/page.tsx    ← Customer intake form
        ├── result/page.tsx    ← Deal package display
        └── dashboard/page.tsx ← Operator dashboard (internal)
```

---

## Quick Start

### 1. Read PREREQUISITES.md first
Install Java 21, Maven, Node.js 20, and set up your API keys.

### 2. Configure backend
```bash
cd backend/src/main/resources
cp application.properties application-local.properties
# Edit application-local.properties with your real API keys
```

Drop your Google service account JSON at:
```
backend/src/main/resources/service-account.json
```

### 3. Run backend
```bash
cd backend
mvn spring-boot:run
# → http://localhost:8080
```

### 4. Run frontend
```bash
cd frontend
cp .env.example .env.local
npm install
npm run dev
# → http://localhost:3000
```

---

## API Endpoints

| Method | Path | Description |
|--------|------|-------------|
| POST | `/api/leads` | Submit intake form, get deal package back |
| POST | `/api/negotiation/outreach` | Send dealer outreach emails |
| POST | `/api/negotiation/counteroffer` | Generate counteroffer from dealer reply |

### Example: POST /api/leads
```json
{
  "make": "Toyota",
  "model": "Camry",
  "trim": "XSE V6",
  "year": 2024,
  "condition": "new",
  "budget": 42000,
  "zipCode": "75034",
  "hasTradeIn": false,
  "timeline": "this_week",
  "customerName": "John Smith",
  "customerEmail": "john@gmail.com"
}
```

### Example: POST /api/negotiation/counteroffer
```json
{
  "carSummary": "2024 Toyota Camry XSE V6 (New)",
  "currentOffer": "38500",
  "dealerReply": "The best we can do is $40,200 out the door, that includes all fees..."
}
```

---

## Pages

| URL | Description |
|-----|-------------|
| `/` | Landing page (customer-facing) |
| `/intake` | Intake form |
| `/result` | Deal package display (after form submission) |
| `/dashboard` | Operator dashboard — send outreach, generate counteroffers |

---

## Google Sheets Structure

The backend writes to 3 tabs automatically:

| Tab | Columns |
|-----|---------|
| `Leads` | leadId, timestamp, name, email, phone, year, make, model, trim, condition, budget, monthly, zip, tradeIn, tradeInDetails, timeline, status |
| `DealPackages` | leadId, timestamp, carSummary, msrp, fairMarket, target, walkAway, rationale, strategy |
| `DealerOutreach` | leadId, timestamp, dealerEmail, stage, emailBody, status, dealerReply, quotedPrice, notes |

You manage the "DealerOutreach" tab manually — update status to "REPLIED" and fill in the dealer's quoted price when they respond.

---

## Using Claude Code

Once installed (see PREREQUISITES.md), you can iterate on this project:

```bash
cd outthedoordeals/backend
claude

# Example prompts:
# "Add a GET /api/leads endpoint that reads all leads from Google Sheets"
# "Add rate limiting to the /api/leads endpoint — max 10 requests per hour per IP"
# "Add an endpoint to update dealer outreach status in the Sheets tracker"
# "Add input sanitization to all endpoints"
```

---

## Deployment

### Backend → Railway
1. Create account at https://railway.app
2. New project → Deploy from GitHub
3. Set environment variables in Railway dashboard (ANTHROPIC_API_KEY, etc.)
4. Railway auto-detects Spring Boot via pom.xml

### Frontend → Vercel
1. Push frontend/ to GitHub
2. Import at https://vercel.com
3. Set `NEXT_PUBLIC_API_URL` to your Railway backend URL
4. Deploy

---

## MVP Roadmap

- [x] Customer intake form
- [x] Claude-powered deal package generation
- [x] 4-script negotiation email system
- [x] Dealer outreach via Gmail
- [x] Google Sheets deal tracking
- [x] Operator dashboard (outreach + counteroffer)
- [ ] Dealer response tracking (manual → automated)
- [ ] Payment integration (Stripe)
- [ ] Email confirmation to customer on submission
- [ ] Admin auth on dashboard page
- [ ] Dealer price comparison view
