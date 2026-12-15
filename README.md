# TodoTwo

A shared family todo list. Type one line, such as `Take out the trash every Tue 7am #home @Jo`. Dates, recurrence, #tags and @people are parsed as you type. The **Now** view shows only what's late or due in the next 24 hours. Postpone takes one tap or the `P` key.

- Spec: [`docs/superpowers/specs/2026-12-14-todotwo-design.md`](docs/superpowers/specs/2026-12-14-todotwo-design.md)
- Plan: [`docs/superpowers/plans/2026-12-14-todotwo-v1.md`](docs/superpowers/plans/2026-12-14-todotwo-v1.md)

## Develop

```bash
npm install
cp .env.example .env        # set HOUSEHOLD_PASSCODE and SESSION_SECRET
npx tsx --env-file=.env src/server/index.ts   # API on :8080
npx vite                    # web on :5173, proxies /api
npm test
```

## Keyboard

`N` new · `J`/`K` move · `P` postpone · `X` done · `E` edit · `/` focus entry

## Run with Docker (Mac, Raspberry Pi, any server)

The image is built for arm64 (Apple Silicon Macs, Raspberry Pi 3/4/5 on a 64-bit OS) and amd64 (Intel Macs, PCs). 32-bit Pi OS is not supported. TodoTwo uses about 60 MB of RAM.

```bash
git clone https://github.com/pwever/todotwo.git && cd todotwo
cp .env.example .env   # set HOUSEHOLD_PASSCODE (8+ chars) and SESSION_SECRET (openssl rand -hex 32)

docker compose up -d --build     # build locally
# or: docker compose pull && docker compose up -d   (image GitHub builds on every push to main)
```

Open `http://localhost:8080`, or open `http://<this-machine's-IP>:8080` from a phone on the same Wi-Fi.

- **Data** lives in the `todotwo_data` volume and survives restarts and upgrades. To back it up, run `docker compose cp todotwo:/data/todotwo.db ./backup.db`.
- **Restarts:** `restart: unless-stopped` brings the app back after a crash or a reboot, as long as Docker itself starts at login.
- **Upgrade:** run `git pull && docker compose up -d --build`.
- **Logs:** run `docker compose logs -f`.
- **Plain http:** compose sets `COOKIE_SECURE=false` so login works over http on your network. If you put the app behind HTTPS, set `COOKIE_SECURE=true` in `.env`.
- **Private GHCR package:** run `docker login ghcr.io -u <github-user>` first, using a token with `read:packages`. The other way is to build locally.
- **Import the 2011 app's data:** run `docker compose run --rm -v "$PWD/old.sqlite3:/old.sqlite3" todotwo node dist/scripts/import-old.js /old.sqlite3`.

## Deploy to Fly.io

```bash
fly launch --no-deploy                 # pick an app name, keep the fly.toml
fly volumes create todotwo_data --size 1
fly secrets set HOUSEHOLD_PASSCODE='at-least-8-chars' SESSION_SECRET="$(openssl rand -hex 32)"
# optional daily digest at 07:00
fly secrets set RESEND_API_KEY='…' DIGEST_FROM='TodoTwo <todo@yourdomain>' APP_URL='https://<app>.fly.dev'
fly deploy
```

One machine with a 1 GB volume holds the SQLite database. Each person's digest email is set under **People** in the app. If nobody has an email, `DIGEST_TO` (comma-separated) is used.

## Import the 2011 app's data

```bash
npx tsx scripts/import-old.ts path/to/development.sqlite3
```
