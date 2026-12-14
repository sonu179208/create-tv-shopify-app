# `create-tv-shopify-app`

Zero-dependency cross-platform CLI (**Windows, macOS, Linux**) to scaffold a unified Shopify App powered by **Kaghati SDK** ([`@sonu179208/shopify-base` / `kaghati-sdk`](https://github.com/sonu179208/kaghati-sdk)).

Each scaffolded app includes:
- Shopify OAuth + Automatic Token Exchange + Expiring Offline Tokens (`expiring=1`) & `refresh_token` auto-rotation
- **Sequential 4-Step Onboarding Wizard** after install (`Connectors` -> `Webhooks` -> `Initial Sync` -> `Staff Access`)
- **Wondersoft ERP** & **Shiprocket** connectors (credentials + test connection)
- Initial Webhooks (`orders`, `products`, `customers`) with enable/disable toggles & BullMQ processing
- First-time / Historical Sync (`full`, `today`, `last_7_days`, `last_30_days`, `last_60_days`, `last_90_days`, `date_range`) + live **Sync Status** table
- Dedicated **Staff Management** pages (`/staff` & `/portal/staff` with Create, Update, Delete) + External Staff Orders Portal (`/portal`)

---

## 1. Prerequisites (Pehle se kya installed hona chahiye)

### Local Machine (Windows / macOS / Linux)
- **Node.js `>= 20.0.0`** (recommended `v22 LTS`) & **npm**
- **PostgreSQL `>= 15`** running locally on port `5432`
- **Redis `>= 6`** running locally on `127.0.0.1:6379` (Windows: Memurai / Redis-for-Windows / WSL2 Redis; Linux/macOS: native `redis-server`)
- **Shopify CLI** (`npm install -g @shopify/cli@latest`) — optional during creation, needed for `shopify app dev`

### Production Linux Server (Deploy ke time)
- **Node.js `>= 20`**, **PostgreSQL `>= 15`**, **Redis `>= 6`**, **Nginx**, **Certbot (SSL)**, **PM2**, **Git**

---

## 2. Create a New Shopify App

```bash
npx --yes github:sonu179208/create-tv-shopify-app my-client-app --link-shopify
```

With explicit flags:

```bash
npx --yes github:sonu179208/create-tv-shopify-app my-client-app \
  --domain https://my-client.shopifydev.me \
  --portal https://my-client.shopifydev.me/portal \
  --port 3010 \
  --link-shopify \
  --yes
```

Options:
- `--domain <url>`: Public HTTPS URL (`default: https://<app-name>.shopifydev.me`)
- `--portal <url>`: Staff Portal URL (`default: <domain>/portal`)
- `--port <number>`: App server port (`default: 3010`)
- `--no-wondersoft`: Exclude Wondersoft connector
- `--no-shiprocket`: Exclude Shiprocket connector
- `--no-install`: Skip `npm install --include=dev`
- `--link-shopify`: Run `shopify app config link` automatically
- `--yes, -y`: Non-interactive defaults

---

## 3. Local Development Setup

```bash
cd my-client-app
cp .env.example .env      # PowerShell: Copy-Item .env.example .env
```

1. Create an empty Postgres DB matching `DATABASE_URL` in `.env` (for example `my_client_app`). Tables migrate automatically on first start.
2. Keep `SHOPIFY_API_KEY`, `SHOPIFY_API_SECRET`, and `HOST` commented out in `.env` when using `shopify app dev` (Shopify CLI injects them automatically).
3. Start local dev:
   ```bash
   shopify app config link
   shopify app dev
   ```

---

## 4. Deploy to a Production Server (Summary)

1. Install **Node.js 22**, **PostgreSQL**, **Redis**, **Nginx**, **Certbot**, and **PM2** on your Ubuntu/Debian VPS.
2. Create PostgreSQL user & database, and verify `redis-cli ping` returns `PONG`.
3. Clone your app repo on the server and build:
   ```bash
   npm install --include=dev
   npm run build
   ```
4. Configure `.env` with production `APP_URL`, `PORTAL_URL`, `DATABASE_URL`, `REDIS_URL`, `SHOPIFY_API_KEY`, `SHOPIFY_API_SECRET`, `ENCRYPTION_KEY`, `JWT_SECRET`.
5. Run with PM2 (`node dist/server/server.js` on `127.0.0.1:3010`), configure Nginx reverse proxy + Certbot SSL, and set App URL + `/auth/callback` redirect URL in Shopify Partners Dashboard.
6. Verify `curl https://your-domain.com/healthz`.

Full step-by-step VPS deployment instructions (including PostgreSQL commands, Nginx config, PM2 `ecosystem.config.cjs`, SSL, and SDK updates):
- [`kaghati-sdk` Full Server Deployment Guide](https://github.com/sonu179208/kaghati-sdk#4-production-server-deployment-guide-ubuntu--debian-vps)
