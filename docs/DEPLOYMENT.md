# Deployment

> **Hosting choice, 22 Dec 2026: Microsoft Azure App Service** (next section). The Render steps below still work and stay as
> the free alternative. Atlas, Cloudinary and Brevo are set up the same way for both.

## Azure App Service

One Linux web app (Node 22) serves the API and the built React app. **Live since 2026-12-22:**
https://nustconnect.azurewebsites.net (subscription "Azure for Students", resource group `nustconnect`, region Central India).

The plan is the **Free F1** tier, so it costs no credit. Limits: 60 CPU minutes a day, 1 GB memory, it sleeps when idle (the
first visit after a break is slow) and there is no Always On. If that is too slow for the demo:
`az appservice plan update -g nustconnect -n nustconnect-plan --sku B1` (paid from the student credit).
The student subscription only allows these regions: malaysiawest, austriaeast, eastasia, polandcentral, centralindia.

```bash
az account set --subscription "Azure for Students"
az group create -n nustconnect -l centralindia
az appservice plan create -g nustconnect -n nustconnect-plan --is-linux --sku F1 -l centralindia
az webapp create -g nustconnect -p nustconnect-plan -n nustconnect --runtime "NODE:22-lts"
az webapp update -g nustconnect -n nustconnect --https-only true
az webapp config set -g nustconnect -n nustconnect --startup-file "npm start" --ftps-state Disabled
```

- **App settings** (`az webapp config appsettings set ... --settings KEY=value ...`): `NODE_ENV=production`, `TRUST_PROXY=1`,
  `VITE_DEV_FAKE_AUTH=false`, `CLIENT_URL=https://nustconnect.azurewebsites.net`, `MONGODB_URI`, a random `JWT_SECRET`
  (32+ characters), `SMTP_HOST=smtp-relay.brevo.com`, `SMTP_PORT=587`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM`,
  `CLOUDINARY_URL` and `SCM_DO_BUILD_DURING_DEPLOYMENT=false`. Never commit the values.
- **Deploy (every release):** Azure does not build. Build a clean copy of `main` and upload it:

  ```bash
  rm -rf /tmp/nc && mkdir /tmp/nc && git archive main | tar -x -C /tmp/nc && cd /tmp/nc
  npm ci && npm run build && npm prune --omit=dev && rm -rf client/src docs .github
  zip -qry ../nc.zip . && az webapp deploy -g nustconnect -n nustconnect --src-path ../nc.zip --type zip --clean true
  ```

  Then check `https://nustconnect.azurewebsites.net/api/health` shows `"db":"connected"`.
- **Demo data:** loaded into Atlas once with the command in "Load the demo data" below.
- **Client addresses:** Azure adds a port to `X-Forwarded-For`. `stripForwardedPorts` in `server/src/core/app.js` removes it, so
  the per-IP rate limits work.
- **Logs:** `az webapp log tail -g nustconnect -n nustconnect`. **Delete everything:** `az group delete -n nustconnect`.

## Render (free alternative)

NUSTConnect runs as **one Render web service** that serves both the API and the built React app from the same origin.
Auth cookies therefore stay first-party, and there is no CORS setup and no separate frontend host.

| Need | Service (free tier) | Why |
|------|---------------------|-----|
| App (API + website) | **Render** free web service | Auto-deploys from `main` (`render.yaml`). 512 MB RAM. Sleeps after ~15 min idle; the first visit then takes 30–60 s. |
| Database | **MongoDB Atlas** M0 | 512 MB, no expiry. |
| Uploaded photos | **Cloudinary** free plan | Render's disk is wiped on every deploy and restart, so photos go to Cloudinary (`server/src/core/storage.js`). |
| Email | **Brevo** free plan (SMTP) | About 300 emails a day for verification, password reset and the digest. |

## One-time setup

### 1. MongoDB Atlas
1. Create a free account at cloud.mongodb.com, then a **Free (M0)** cluster. Pick a region close to Render's
   (e.g. AWS Singapore).
2. **Database Access** → add a database user with a generated password.
3. **Network Access** → add `0.0.0.0/0` (allow from anywhere). Render's free tier has no fixed IP addresses.
4. **Connect → Drivers** → copy the connection string, and add the database name before the `?`:
   `mongodb+srv://USER:PASSWORD@CLUSTER.mongodb.net/nustconnect?retryWrites=true&w=majority`

### 2. Cloudinary
1. Create a free account at cloudinary.com.
2. Dashboard → **API Keys** → copy the **API environment variable**. It looks like
   `cloudinary://123456789:abcDEF...@your-cloud-name`. That whole string is `CLOUDINARY_URL`.

### 3. Brevo (email)
1. Create a free account at brevo.com.
2. **Senders, domains & dedicated IPs → Senders** → add and verify the address emails will come from (e.g. your Gmail).
3. **SMTP & API → SMTP** → note the **login** (looks like `xxxx@smtp-brevo.com`) and create an **SMTP key**.
4. Values: `SMTP_USER` = that login, `SMTP_PASS` = the SMTP key, `MAIL_FROM` = `NUSTConnect <the-verified-address>`.
   Without a custom domain, some emails may land in spam. That's fine for a demo.

### 4. Render
1. Sign in at render.com with GitHub and give Render access to the `NustConnect` repository.
2. **New → Blueprint** → pick the repo. Render reads `render.yaml` and asks for the secret values:

   | Variable | Value |
   |----------|-------|
   | `MONGODB_URI` | the Atlas string from step 1 |
   | `CLIENT_URL` | `https://nustconnect.onrender.com`, or whatever URL Render shows for the service (fix it after the first deploy if different) |
   | `CLOUDINARY_URL` | from step 2 |
   | `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM` | from step 3 |
   | `SEED_DEMO_PASSWORD` | a password for the demo accounts (not `Demo12345`) |

   `JWT_SECRET` is generated by Render. `NODE_ENV`, `TRUST_PROXY`, `SMTP_HOST` and `SMTP_PORT` come from `render.yaml`.
3. Apply. The first build takes a few minutes. Then open `https://<your-service>.onrender.com/api/health`: it should show
   `"db":"connected"`.
4. Optional: **Settings → Auto-Deploy → "After CI checks pass"**, so a push with failing tests is never deployed.

### 5. Load the demo data (from your laptop, once)
```bash
MONGODB_URI="<the Atlas string>" NODE_ENV=production SEED_DEMO_PASSWORD="<same as on Render>" npm run seed -- all
```
Shell variables override `.env`, so this writes to Atlas and not to your local database. The demo accounts are listed in
the README and use `SEED_DEMO_PASSWORD`.

## Every deploy after that
Push to `main`. Render rebuilds (`npm ci --include=dev && npm run build`) and restarts (`npm start`). Watch the
**Logs** tab. At startup the server warns if `CLOUDINARY_URL` or `SMTP_HOST` is missing, and refuses to start without
`MONGODB_URI`, a 32+ character `JWT_SECRET`, or with `VITE_DEV_FAKE_AUTH=true`.

## Limits to remember
- **Cold starts:** the first request after ~15 minutes idle takes 30–60 s. Before a demo, open the site a minute early.
- **750 free instance hours a month** per Render account: enough for one service running all month.
- **Atlas M0:** 512 MB storage and shared CPU. Fine for demo data. Don't load-test it.
- **Daily jobs** (bill reminders, then the email digest) run inside the server: 30 seconds after it starts, then checked every
  hour, each at most once a day. While the service sleeps nothing runs; overdue jobs run after the next visit wakes it.
  `DAILY_JOBS=false` turns them off.
- **Map tiles** come from OpenStreetMap's public servers, which are fine for light use.

## Checking a production build locally
```bash
npm run build
NODE_ENV=production PORT=5071 JWT_SECRET=$(openssl rand -base64 32) CLIENT_URL=http://localhost:5071 npm start
```
Open http://localhost:5071. Secure cookies work on `localhost`.
