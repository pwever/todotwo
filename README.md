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
