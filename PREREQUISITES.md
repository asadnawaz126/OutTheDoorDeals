# OutTheDoorDeals — Prerequisites & Environment Setup

This document covers everything you need installed before running the project or handing it to Claude Code.

---

## System Requirements

| Tool | Minimum Version | Recommended |
|---|---|---|
| Java (JDK) | 17 | 21 (LTS) |
| Maven | 3.8+ | 3.9+ |
| Node.js | 18+ | 20 LTS |
| npm | 9+ | 10+ |
| Git | 2.39+ | latest |

---

## 1. Java (JDK 21)

### macOS
```bash
# Option A: Homebrew (recommended)
brew install openjdk@21

# Add to PATH (add this to ~/.zshrc or ~/.bashrc)
export JAVA_HOME=$(brew --prefix openjdk@21)
export PATH=$JAVA_HOME/bin:$PATH

# Verify
java -version
```

### Windows
Download from: https://adoptium.net/temurin/releases/?version=21
- Choose Windows x64 .msi installer
- Run installer (it sets JAVA_HOME automatically)
- Open a new terminal and verify: `java -version`

### Linux (Ubuntu/Debian)
```bash
sudo apt update
sudo apt install openjdk-21-jdk
java -version
```

---

## 2. Maven

### macOS
```bash
brew install maven
mvn -version
```

### Windows
Download from: https://maven.apache.org/download.cgi
- Download Binary zip archive
- Extract to C:\Program Files\Apache\maven
- Add C:\Program Files\Apache\maven\bin to your PATH environment variable
- Verify: `mvn -version`

### Linux
```bash
sudo apt install maven
mvn -version
```

---

## 3. Node.js (v20 LTS)

### All platforms — recommended via nvm (Node Version Manager)

**macOS / Linux:**
```bash
curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.40.1/install.sh | bash

# Restart terminal, then:
nvm install 20
nvm use 20
node -v   # should show v20.x.x
npm -v    # should show 10.x.x
```

**Windows:**
Use nvm-windows: https://github.com/coreybutler/nvm-windows/releases
- Download nvm-setup.exe, run installer
- Open new terminal:
```powershell
nvm install 20
nvm use 20
node -v
```

### Or download directly
https://nodejs.org/en — choose "20 LTS"

---

## 4. Claude Code (Optional — for AI-assisted development)

Claude Code is Anthropic's agentic coding tool. It lets you hand this project off to Claude and have it write, edit, and iterate on code autonomously from your terminal.

### Install (macOS / Linux / WSL)
```bash
curl -fsSL https://claude.ai/install.sh | bash
```

### Install (Windows PowerShell)
```powershell
irm https://claude.ai/install.ps1 | iex
```

### Verify
```bash
claude --version
```

### Requirements
- A paid Anthropic account (Claude Pro at $20/month or higher, or API billing enabled)
- On Windows: requires WSL2 or Git for Windows (Git Bash)

### First run
```bash
claude  # will prompt you to authenticate via browser
```

---

## 5. Git

### macOS
```bash
brew install git
git --version
```

### Windows
Download Git for Windows: https://git-scm.com/download/win
- Install with defaults
- Use "Git Bash" as your terminal for Claude Code on Windows

### Linux
```bash
sudo apt install git
```

---

## 6. Accounts & API Keys You'll Need

| Service | Purpose | Cost | Link |
|---|---|---|---|
| Anthropic | Claude API for AI negotiation logic | Pay-per-use (~$0.003/1k tokens for Sonnet) | https://console.anthropic.com |
| Google Cloud | Google Sheets API for deal tracking | Free tier sufficient | https://console.cloud.google.com |
| Resend (optional) | Transactional email for dealer outreach | Free up to 3k emails/month | https://resend.com |
| Gmail SMTP (alternative) | Dealer outreach emails | Free | Use your existing Gmail |
| Vercel | Frontend hosting | Free tier | https://vercel.com |
| Railway or Render | Backend hosting | Free tier available | https://railway.app or https://render.com |

---

## 7. Environment Variables

### Backend (`backend/src/main/resources/application.properties` or `.env`)

```
ANTHROPIC_API_KEY=sk-ant-xxxxxxxxxxxxxxxx
GOOGLE_SHEETS_SPREADSHEET_ID=your_spreadsheet_id_here
GOOGLE_SERVICE_ACCOUNT_JSON=path/to/service-account.json
MAIL_USERNAME=your@gmail.com
MAIL_PASSWORD=your_app_password
FRONTEND_URL=http://localhost:3000
```

### Frontend (`frontend/.env.local`)
```
NEXT_PUBLIC_API_URL=http://localhost:8080
```

---

## 8. Google Sheets Setup

1. Go to https://console.cloud.google.com
2. Create a new project (e.g., "CardealAI")
3. Enable the **Google Sheets API**
4. Go to IAM & Admin → Service Accounts → Create Service Account
5. Give it a name, click Create
6. On the Keys tab → Add Key → JSON → download the file
7. Save it as `backend/src/main/resources/service-account.json`
8. Create a new Google Sheet at https://sheets.google.com
9. Share the sheet with the service account email (it ends in `@your-project.iam.gserviceaccount.com`) with Editor access
10. Copy the Sheet ID from the URL: `https://docs.google.com/spreadsheets/d/THIS_PART_HERE/edit`
11. Paste it into `GOOGLE_SHEETS_SPREADSHEET_ID`

---

## 9. Gmail App Password (if using Gmail for outreach)

Gmail requires an App Password (not your regular password) for SMTP access:
1. Go to https://myaccount.google.com/security
2. Enable 2-Step Verification if not already enabled
3. Go to App Passwords (search for it in the security page)
4. Generate a new app password for "Mail" on "Windows Computer" (or any device)
5. Copy the 16-character password into `MAIL_PASSWORD`

---

## 10. Running the Project

### Backend (Spring Boot)
```bash
cd outthedoordeals/backend
mvn spring-boot:run
# Runs on http://localhost:8080
```

### Frontend (Next.js)
```bash
cd outthedoordeals/frontend
npm install
npm run dev
# Runs on http://localhost:3000
```

---

## 11. Using Claude Code with This Project

Once you have Claude Code installed and authenticated, you can run it from either the backend or frontend directory:

```bash
# From the backend
cd outthedoordeals/backend
claude

# Example prompts to give Claude Code:
# "Add a new endpoint to track dealer responses and update the Google Sheet"
# "Add input validation to the LeadRequest model"
# "Add a retry mechanism to the email sending service"
# "Add a new field to the intake form and wire it through the backend"
```

Claude Code will read the existing code structure and build on top of it correctly.

---

## Troubleshooting

**`java: command not found`** — Java not on PATH. Re-run the export PATH line and restart terminal.

**`mvn: command not found`** — Maven not on PATH. Check installation step above.

**`node: command not found`** — nvm not loaded. Run `source ~/.bashrc` or `source ~/.zshrc`, then retry.

**`claude: command not found`** after install — Run `source ~/.bashrc` or open a new terminal window.

**Spring Boot won't start — port 8080 in use** — Either kill the process using 8080 or change `server.port=8081` in `application.properties`.

**Google Sheets 403 error** — Make sure you shared the sheet with the service account email address specifically (not just anyone with the link).
