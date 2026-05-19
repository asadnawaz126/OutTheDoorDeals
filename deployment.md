# OutTheDoorDeals — Deployment Guide

> Complete step-by-step instructions for deploying on Railway (backend), Vercel (frontend), and Cloudflare (DNS + email). Written for first-time users of all three platforms.

---

## Overview

| Platform | What it hosts | Custom domain |
|----------|--------------|---------------|
| Vercel | Next.js frontend | outthedoordeals.com |
| Railway | Spring Boot backend | api.outthedoordeals.com |
| Cloudflare | DNS + email routing | (manages the domain) |

**Order matters:** Do Railway first (you need the backend URL before configuring Vercel), then Vercel, then Cloudflare DNS.

---

## Prerequisites

Before you start, have these ready:

- Your GitHub repository (code must be pushed to GitHub)
- Your `service-account.json` file (Google Sheets credentials — keep this file secret, never commit it)
- All API keys:
  - `ANTHROPIC_API_KEY`
  - `GOOGLE_SHEETS_SPREADSHEET_ID`
  - `GOOGLE_PLACES_API_KEY` (temporary, until MarketCheck migration)
  - `MARKETCHECK_API_KEY` (when ready)

---

## Part 1 — Railway (Backend)

Railway hosts your Spring Boot Java backend. It reads `railway.toml` from the root of your repo, which already points it to the `backend/` directory.

### Step 1 — Create a Railway account

1. Go to [railway.app](https://railway.app)
2. Click **Start a New Project**
3. Sign in with GitHub (recommended — it connects your repos automatically)
4. Authorize Railway to access your GitHub account

### Step 2 — Create a new project

1. After logging in, click **New Project**
2. Select **Deploy from GitHub repo**
3. Find and select your OutTheDoorDeals repository
4. Railway will detect `railway.toml` and configure the build automatically

> Railway reads `railway.toml` at the root of your repo. It already contains:
> ```toml
> [build]
> builder = "NIXPACKS"
>
> [deploy]
> startCommand = "java -jar backend/target/*.jar"
> ```
> You do not need to change anything.

### Step 3 — Set environment variables

1. In your Railway project, click on your service (the card that appeared after linking your repo)
2. Click the **Variables** tab
3. Add each variable below by clicking **New Variable**:

| Variable name | Value |
|--------------|-------|
| `ANTHROPIC_API_KEY` | your Anthropic key |
| `GOOGLE_PLACES_API_KEY` | your Google Places key |
| `MARKETCHECK_API_KEY` | your MarketCheck key (add when ready) |
| `GOOGLE_SHEETS_SPREADSHEET_ID` | the ID from your Google Sheet URL |
| `GOOGLE_SERVICE_ACCOUNT_JSON` | paste the entire contents of service-account.json here (see note below) |
| `FRONTEND_URL` | https://outthedoordeals.com |

> **About GOOGLE_SERVICE_ACCOUNT_JSON:** Open your `service-account.json` file in a text editor, select all the text, and paste it as the value of this variable. This is safer than uploading the file — it never touches disk. Your backend code should be updated to read this env var instead of reading the file from disk. See the note at the end of this section.

4. Click **Deploy** (or it may redeploy automatically after you save variables)

### Step 4 — Confirm the build succeeded

1. Click the **Deployments** tab
2. Watch the build log — a successful Spring Boot build ends with:
   ```
   Started OutthedoordealsApplication in X.XXX seconds
   ```
3. If the build fails, check the log for the error. Common issues:
   - Missing env variable → add it in the Variables tab and redeploy
   - Java version mismatch → Railway auto-detects Java 21 from pom.xml, should work

### Step 5 — Get your Railway URL

1. Click the **Settings** tab on your service
2. Under **Domains**, copy the auto-generated URL (looks like `https://outthedoordeals-production-xxxx.up.railway.app`)
3. Save this URL — you will need it for Vercel and for the custom domain step

### Step 6 — Add a custom domain (api.outthedoordeals.com)

1. In the **Settings** tab → **Domains** section, click **Custom Domain**
2. Type: `api.outthedoordeals.com`
3. Railway will show you a CNAME record to add in Cloudflare — save these values:
   - **Name:** `api`
   - **Target:** something like `outthedoordeals-production-xxxx.up.railway.app`
4. You will add this record in Cloudflare in Part 3

### Step 7 — Upgrade to Hobby plan (recommended before demos)

Railway's free tier sleeps after inactivity, causing 30-second cold starts.

1. Go to **Account Settings** → **Billing**
2. Upgrade to **Hobby** ($5/month)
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
| `NEXT_PUBLIC_API_URL` | your Railway URL from Step 5 above (e.g. `https://outthedoordeals-production-xxxx.up.railway.app`) |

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

### Step 3 — Add DNS record for Railway (backend)

| Type | Name | Target | Proxy status |
|------|------|--------|--------------|
| CNAME | `api` | your Railway domain (e.g. `outthedoordeals-production-xxxx.up.railway.app`) | DNS only (orange cloud OFF) |

> Set the `api` record to **DNS only** (grey cloud), not proxied. Railway handles its own SSL and proxying through Cloudflare can interfere with it.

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
- Check Railway logs for the error
- Most common cause: missing environment variable. Check all vars are set in Railway → Variables tab.

**Frontend can't reach backend (CORS error in browser console):**
- Make sure `FRONTEND_URL` in Railway is set to exactly `https://outthedoordeals.com` (no trailing slash)
- Make sure `NEXT_PUBLIC_API_URL` in Vercel points to the correct Railway URL

**Domain shows "Certificate error" or doesn't load:**
- DNS changes can take up to 24 hours to propagate globally. Wait and try again.
- Make sure the A record for `@` points to `76.76.21.21` (Vercel's IP)

**Email to support@ not arriving:**
- Confirm you clicked the verification link Cloudflare sent to your Gmail
- Check Cloudflare → Email → Email Routing → the address rule is enabled (toggle should be blue)

**Railway cold start (30-second delay on first request):**
- Upgrade to Railway Hobby plan ($5/mo) — keeps the backend always-on

---

## Environment Variable Reference

### Railway (backend)

| Variable | Description |
|----------|-------------|
| `ANTHROPIC_API_KEY` | Claude API key from console.anthropic.com |
| `GOOGLE_PLACES_API_KEY` | Google Places key (temporary) |
| `MARKETCHECK_API_KEY` | MarketCheck key (Phase 1) |
| `GOOGLE_SHEETS_SPREADSHEET_ID` | Spreadsheet ID from your Sheet's URL |
| `GOOGLE_SERVICE_ACCOUNT_JSON` | Full contents of service-account.json |
| `FRONTEND_URL` | `https://outthedoordeals.com` |

### Vercel (frontend)

| Variable | Description |
|----------|-------------|
| `NEXT_PUBLIC_API_URL` | `https://api.outthedoordeals.com` |
