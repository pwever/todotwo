# TodoTwo design spec

Date: 2026-12-14 · Status: draft for approval
Mockups: https://claude.ai/artifact/997pNbPHMz2ZNjJ4w9GxQq

## Intent

TodoTwo relaunches a personal todo app from 2011 (Rails, single user) as a shared family list. The old app worked because entry was a single text field with natural-language dates ("Call Jason in 3 weeks #call"), and it hid anything not yet relevant. It fell out of use because it was hard to reach from different devices and didn't sync. The new version keeps the fast entry and the "only what matters now" view. It runs on the web, so it works the same on a computer and a phone, and the whole household shares one list.

## Goals

- Add a task in one line of text. Dates, times, recurrence, #tags and @person are parsed from it, and you see the parse before you submit.
- The default **Now** view shows only tasks that are late or due in the next 24 hours.
- Postponing takes one gesture: swipe on a phone, `P` or hover chips on desktop. The app counts postpones and nudges you when a task keeps getting pushed.
- One shared household list. Any task can be assigned to a family member, and the list can be filtered by person.
- A daily email digest.
- Works well on desktop and phone browsers, and can be installed to the home screen as a PWA.

## Non-goals (v1)

- Per-user accounts or logins.
- Push notifications, SMS, or adding tasks by email.
- Native apps.
- Multiple lists or households.
- Subtasks, task chaining, and location-based context (these were ideas in the old README).

## Anti-goals (it fails if…)

- Entry gets slower than typing one line and pressing Enter.
- A date is parsed wrong without you noticing.
- Undated tasks clutter the Now view.
- Visually, it turns into a busy, colour-heavy dashboard.

## Approaches considered

| | Approach | Trade-off |
|---|---|---|
| **A (picked)** | Node server with SQLite on a Fly.io volume, and a small PWA frontend | Simple, cheap, fully owned. Sync is "refresh or poll", which is fine for a family. |
| B | Supabase backend with a static frontend | Auth and realtime come free, but it adds a vendor dependency and auth we don't need. |
| C | Cloudflare Workers + D1 | Nearly free, but platform-specific APIs and the workers runtime are limiting for email/cron. |

Picked A at the person's request ("node app on fly.io").

## Product design

### Views
- **Now** (default): two sections, **Late** first, then **Next 24 hours**, each sorted by due time. The footer counts the hidden items ("9 more this week · 12 in Someday").
- **Upcoming**: everything dated after the next 24 hours, grouped by day.
- **Someday**: undated tasks, grouped by tag, each with a quick "+ date".
- **Done**: recently completed tasks, newest first, with undo.
- **Person filter** on every view: Everyone, or one person.

### Entry and parsing
- One text field: at the top on desktop, pinned at the bottom on a phone.
- As you type, recognised pieces become inline tokens: the date/time, recurrence ("every Tue", "daily"), `#tag`, and `@person`. A preview line below shows the result ("→ Tue Dec 15, 7:00 AM · repeats weekly · for Jo").
- Enter adds the task. What gets stored is the title with the tokens removed, plus the raw input.
- If no time is given, a date means all-day. "Tonight" means 8 PM, "tomorrow" means 9 AM, and "weekend" means Saturday 10 AM. These defaults should be easy to change in one place.
- An unknown `@name` offers to add that person.

### Postpone
- Presets: Tonight, Tomorrow, This weekend, Next week, In a month, Someday, and Type… (free text with a parsed preview).
- Desktop: hover chips on the row, or the `P` key on the focused row. Phone: swipe left to show Postpone and Done, and Postpone opens a bottom sheet.
- Every postpone increments `postpone_count`. From 3 postpones on, the row shows "↷ 3×". From 6 on, it shows a nudge to drop it or hand it to someone.

### Recurrence
- Supported phrases: "every day/weekday/Tue/2 weeks/month", "daily", "weekly". Completing a recurring task creates its next occurrence. Postponing a recurring task moves only that occurrence.

### People
- A simple `people` table with name and colour, managed from a small settings screen. A task has zero or one assignee. Rows show the assignee as an initial avatar.

### Visual language
- Inter on a warm off-white background (#F4F3EF), with white cards.
- Ink is #1B1B18, muted text is #6B6A63, and the one accent is blue (#2557D6).
- Red (#B93815) is used only for late tasks.
- Tags use a curated palette of muted pairs instead of hashed colours.
- Time shows as quiet relative text ("in 4h", "tomorrow 4 PM", "2 days late").
- Dense single-line rows with touch targets of at least 44px on phones. Dark mode comes later.

### Keyboard (desktop)
`N` new · `P` postpone · `X` done · `/` search · `J/K` move · `E` edit · `⌘Z` undo.

## Technical design

- **Runtime:** Node 22 LTS with TypeScript, on one Fly.io machine with a volume for SQLite.
- **Server:** a small HTTP framework (Hono or Fastify; builder's call) serving a JSON API and the static frontend.
- **DB:** SQLite (better-sqlite3), with migrations in the repo. Tables:
  - `tasks`(id, title, raw_input, due_at, all_day, recur_rule, assignee_id, postpone_count, done_at, created_at, updated_at)
  - `tags`(id, name, color)
  - `task_tags`(task_id, tag_id)
  - `people`(id, name, color, email)
- **Parsing:** a shared TypeScript module that wraps `chrono-node` plus our own rules for recurrence, #tags and @people. It runs in the browser for the live preview and on the server as the source of truth, so both always agree.
- **Frontend:** a lightweight SPA (Vite with Preact or plain TS; builder's call) as an installable PWA. It refreshes on focus and polls every 30 seconds for family changes. There's no realtime in v1.
- **Access:** no accounts. The household is protected by one shared passcode, which is remembered on each device with a long-lived cookie. Proposed default, so the list isn't open to the internet.
- **Time zone:** one household time zone (America/Los_Angeles), set in config.
- **Email:** a daily digest at 7 AM, via a scheduled Fly machine or an in-process cron, sent through a transactional email provider (Resend or Postmark; builder's call). It goes to every person with an email address, or to one household address.
- **Data import:** optional script to import the old SQLite data (todos and tags) from the old app.
- **Tests:** unit tests on the parser (the riskiest part) using a table of real phrases, including the old README examples. Plus API tests for postpone, recurrence and the Now-view query.

## Left to the builder
- Exact framework choices where marked.
- Final copy and any icon set beyond simple stroke SVGs.
- Fly region and machine size (the smallest is fine).
