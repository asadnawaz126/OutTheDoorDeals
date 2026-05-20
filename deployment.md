# OutTheDoorDeals — Deployment Guide

> Complete step-by-step instructions for deploying on Render (backend), Vercel (frontend), and Cloudflare (DNS + email). Written for first-time users of all three platforms.

---

## Overview

| Platform | What it hosts | Custom domain |
|----------|--------------|---------------|
| Vercel | Next.js frontend | outthedoordeals.com |
| Render | Spring Boot backend | api.outthedoordeals.com |
| Cloudflare | DNS + email routing | (manages the domain) |

**Order matters:** Do Render first (you need the backend URL before configuring Vercel), then Vercel, then Cloudflare DNS.

---

## Prerequisites

Before you start, have these ready:

- Your GitHub repository (code must be pushed to GitHub)
- All API keys and secrets:
  - `ANTHROPIC_API_KEY`
  - `GOOGLE_SHEETS_SPREADSHEET_ID`
  - `GOOGLE_SERVICE_ACCOUNT_JSON` (the full contents of your service-account.json — paste as a string)
  - `GOOGLE_PLACES_API_KEY` (temporary, until MarketCheck migration)
  - `MARKETCHECK_API_KEY` (when ready)

---

## Part 1 — Render (Backend)

Render hosts your Spring Boot Java backend. You configure the build and start commands directly in the Render dashboard.

### Step 1 — Create a Render account

1. Go to [render.com](https://render.com)
2. Click **Get Started**
3. Sign in with GitHub (recommended — it connects your repos automatically)
4. Authorize Render to access your GitHub account

### Step 2 — Create a new Web Service

1. After logging in, click **New** → **Web Service**
2. Connect your GitHub account if prompted, then find and select your OutTheDoorDeals repository
3. Click **Connect**

### Step 3 — Configure the service

Fill in the following settings on the configuration screen:

| Setting | Value |
|---------|-------|
| **Name** | `outthedoordeals-backend` |
| **Language** | Docker (auto-selected — leave it) |
| **Region** | Oregon (US West) — or closest to you |
| **Branch** | `main` |
| **Root Directory** | *(leave blank)* |
| **Dockerfile Path** | `./Dockerfile` (the default — leave it) |
| **Instance Type** | Free (or Starter at $7/mo for always-on — see Step 7) |

> Render doesn't have a native Java runtime, so it uses Docker. The `Dockerfile` at the repo root handles the two-stage Maven build and produces a minimal JRE image.

### Step 4 — Set environment variables

Scroll down to **Environment Variables** and add each variable:

| Variable name | Value |
|--------------|-------|
| `ANTHROPIC_API_KEY` | your Anthropic key |
| `GOOGLE_PLACES_API_KEY` | your Google Places key |
| `MARKETCHECK_API_KEY` | your MarketCheck key (add when ready) |
| `GOOGLE_SHEETS_SPREADSHEET_ID` | the ID from your Google Sheet URL |
| `GOOGLE_SERVICE_ACCOUNT_JSON` | paste the entire contents of service-account.json here |
| `FRONTEND_URL` | `https://outthedoordeals.com` |

> **About GOOGLE_SERVICE_ACCOUNT_JSON:** Open your `service-account.json` file in a text editor, select all the text, and paste it as the value of this variable. The backend reads it directly from the environment — no file needed.

### Step 5 — Deploy

1. Click **Create Web Service**
2. Render starts building. Watch the build log — a successful Spring Boot build ends with:
   ```
   Started OutthedoordealsApplication in X.XXX seconds
   ```
3. If the build fails, check the log for the error. Common issues:
   - Missing env variable → add it in the **Environment** tab and click **Manual Deploy**
   - Java version mismatch → Render auto-detects Java 21 from pom.xml, should work

### Step 6 — Get your Render URL

1. At the top of your service page, copy the auto-generated URL (looks like `https://outthedoordeals-backend.onrender.com`)
2. Save this URL — you will need it for Vercel and for the custom domain step

### Step 7 — Add a custom domain (api.outthedoordeals.com)

1. In your service, click **Settings** → scroll to **Custom Domains**
2. Click **Add Custom Domain**
3. Type: `api.outthedoordeals.com` and click **Save**
4. Render will show you a CNAME record to add in Cloudflare — save these values:
   - **Name:** `api`
   - **Target:** something like `outthedoordeals-backend.onrender.com`
5. You will add this record in Cloudflare in Part 3

### Step 8 — Upgrade to Starter plan (recommended before demos)

Render's free tier sleeps after 15 minutes of inactivity, causing cold starts on the next request.

1. In your service, click **Settings** → **Instance Type**
2. Upgrade to **Starter** ($7/month)
3. This keeps your backend always-on

---

## Part 2 — Vercel (Frontend)

Vercel hosts your Next.js frontend. It auto-detects Next.js and handles builds.

### Step 1 — Create a Vercel account

1. Go to [vercel.com](https://vercel.com)
2. Click **Sign Up**
3. Choose **Continue with GitHub**
4. Authorize Vercel to access your GitHub account

### Step 2 — Import your project

1. After logging in, click **Add New Project**
2. Find your OutTheDoorDeals repository in the list
3. Click **Import**
4. Vercel auto-detects Next.js. On the configuration screen:
   - **Framework Preset:** Next.js (auto-detected)
   - **Root Directory:** `frontend` (IMPORTANT — click **Edit** and set this to `frontend`)
   - Leave Build Command and Output Directory as defaults

### Step 3 — Set environment variables

Before clicking Deploy, scroll down to **Environment Variables** and add:

| Variable name | Value |
|--------------|-------|
| `NEXT_PUBLIC_API_URL` | your Render URL from Step 6 above (e.g. `https://outthedoordeals-backend.onrender.com`) |

> Once you set up the custom domain `api.outthedoordeals.com`, come back and update this to `https://api.outthedoordeals.com`.

### Step 4 — Deploy

1. Click **Deploy**
2. Vercel builds your Next.js app and shows a live preview link (something like `https://out-the-door-deals-xxxx.vercel.app`)
3. Test it — open the link and confirm the frontend loads

### Step 5 — Add your custom domain (outthedoordeals.com)

1. In your Vercel project, click **Settings** → **Domains**
2. Type `outthedoordeals.com` and click **Add**
3. Also add `www.outthedoordeals.com` and click **Add**
4. Vercel will show you DNS records to add in Cloudflare:
   - For the root domain (`@`): an **A record** pointing to `76.76.21.21`
   - For `www`: a **CNAME record** pointing to `cname.vercel-dns.com`
5. Save these values — you will add them in Cloudflare in Part 3

### Step 6 — Confirm the domain works

After adding DNS records in Cloudflare (Part 3), come back to Vercel → Settings → Domains. Both domains should show a green checkmark within a few minutes (sometimes up to 24 hours for DNS to propagate).

---

## Part 3 — Cloudflare (DNS + Email)

Cloudflare manages your domain's DNS and routes email. You already have `outthedoordeals.com` here.

### Step 1 — Open your domain's DNS settings

1. Log in to [cloudflare.com](https://cloudflare.com)
2. Click on `outthedoordeals.com` in your dashboard
3. Click **DNS** in the left sidebar
4. Click **Records**

### Step 2 — Add DNS records for Vercel (frontend)

Click **Add record** for each:

**Root domain record:**
| Type | Name | IPv4 address | Proxy status |
|------|------|-------------|--------------|
| A | `@` | `76.76.21.21` | Proxied (orange cloud ON) |

**www subdomain record:**
| Type | Name | Target | Proxy status |
|------|------|--------|--------------|
| CNAME | `www` | `cname.vercel-dns.com` | Proxied (orange cloud ON) |

### Step 3 — Add DNS record for Render (backend)

| Type | Name | Target | Proxy status |
|------|------|--------|--------------|
| CNAME | `api` | your Render domain (e.g. `outthedoordeals-backend.onrender.com`) | DNS only (orange cloud OFF) |

> Set the `api` record to **DNS only** (grey cloud), not proxied. Render handles its own SSL and proxying through Cloudflare can interfere with it.

### Step 4 — Set up email routing (support@outthedoordeals.com)

This lets you receive emails sent to `support@outthedoordeals.com` in your personal Gmail inbox. Free, no mail server needed.

1. In the Cloudflare sidebar, click **Email** → **Email Routing**
2. Click **Get started**
3. Cloudflare will add the required MX records automatically — click **Add records and enable**
4. Under **Routing rules**, click **Create address**
5. Fill in:
   - **Custom address:** `support`
   - **Action:** Send to an email → your personal Gmail address
6. Click **Save**
7. Cloudflare sends a verification email to your Gmail — open it and click **Verify**

After verification, any email sent to `support@outthedoordeals.com` lands in your Gmail inbox.

> To reply as `support@outthedoordeals.com` from Gmail, you can set up "Send mail as" in Gmail Settings → Accounts → Add another email address. Use Gmail's SMTP servers with your Gmail credentials.

---

## Part 4 — Final Wiring

After all three platforms are set up:

### Update NEXT_PUBLIC_API_URL in Vercel

1. Go to Vercel → your project → **Settings** → **Environment Variables**
2. Find `NEXT_PUBLIC_API_URL`
3. Update the value to: `https://api.outthedoordeals.com`
4. Go to **Deployments** and click **Redeploy** on the latest deployment

### Verify the full flow end-to-end

1. Go to `https://outthedoordeals.com` — frontend loads
2. Enter a make/model/year/zip in the search widget — preview card appears (backend responding)
3. Click Get Started → complete the intake form → deal package is generated
4. Confirm the result page shows scripts and dealer contact links

---

## Troubleshooting

**Backend won't start:**
- Check Render logs (click **Logs** in your service) for the error
- Most common cause: missing environment variable. Check all vars are set in the **Environment** tab and redeploy.

**Frontend can't reach backend (CORS error in browser console):**
- Make sure `FRONTEND_URL` in Render is set to exactly `https://outthedoordeals.com` (no trailing slash)
- Make sure `NEXT_PUBLIC_API_URL` in Vercel points to the correct Render URL

**Domain shows "Certificate error" or doesn't load:**
- DNS changes can take up to 24 hours to propagate globally. Wait and try again.
- Make sure the A record for `@` points to `76.76.21.21` (Vercel's IP)

**Email to support@ not arriving:**
- Confirm you clicked the verification link Cloudflare sent to your Gmail
- Check Cloudflare → Email → Email Routing → the address rule is enabled (toggle should be blue)

**Render cold start (delay on first request):**
- Upgrade to the Starter plan ($7/mo) — keeps the backend always-on

---

## Environment Variable Reference

### Render (backend)

| Variable | Description |
|----------|-------------|
| `ANTHROPIC_API_KEY` | Claude API key from console.anthropic.com |
| `GOOGLE_PLACES_API_KEY` | Google Places key (temporary) |
| `MARKETCHECK_API_KEY` | MarketCheck key (Phase 1) |
| `GOOGLE_SHEETS_SPREADSHEET_ID` | Spreadsheet ID from your Sheet's URL |
| `GOOGLE_SERVICE_ACCOUNT_JSON` | Full contents of service-account.json (as a string) |
| `FRONTEND_URL` | `https://outthedoordeals.com` |

### Vercel (frontend)

| Variable | Description |
|----------|-------------|
| `NEXT_PUBLIC_API_URL` | `https://api.outthedoordeals.com` |