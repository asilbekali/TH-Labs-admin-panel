# Task: feed the admin panel's "Mission Control" TV with richer live data

Two parts, for two repos: **A** the TH-LABS API (NestJS + Prisma), **B** the
TH-LABS web app (th-labs.uz + the Studio). Both build on the Agent City work in
`backend-agent-city-prompt.md` — `POST /v1/presence` and `GET /v1/admin/city`
already exist; this only **adds optional fields**. Do not rename or remove any
existing field: the panel reads the old shape and treats every new field as
optional, so A and B can ship in any order.

The panel already works without this — it falls back to real but narrower
numbers (see "Fallbacks" at the end) and shows "—" for all-time revenue.

## A. API

### A1. `POST /v1/presence` — accept the user's current action

Add two optional fields to `HeartbeatDto`:

| field | type | rule |
|---|---|---|
| `action` | string? | max 140 — what they are doing, e.g. "Dubbing UZ → EN" |
| `icon` | string? | `@IsIn(['video','mic','speech','code','play','card','docs','settings','sparkles'])` |

Store both on the in-memory `LivePresence` entry. Lower the prune window from
75 s to **45 s** (the app now beats every 15 s). Keep presence in memory as
today — a single API instance — and say so in the service docblock.

### A2. `GET /v1/admin/city` — new fields

```jsonc
{
  // …everything that is there today, unchanged…
  "people": [{ /* as today */ "action": "Dubbing UZ → EN", "icon": "video" }],
  "allTime": {
    "revenue": { "usd": 1284350 },   // SUM(Payment.amountCents) SUCCEEDED, per currency, all time
    "users": 3412                    // COUNT(User)
  },
  "today": {
    /* as today, plus: */
    "pageVisits": {                  // pageviews today per Studio page, from SiteVisit
      "studio": 96, "realtime": 54, "tts": 41, "developers": 12,
      "works": 33, "billing": 27, "docs": 18, "settings": 9
    },
    "featureUses": { "video": 48, "live": 21, "tts": 30 }  // successful starts today
  }
}
```

- `pageVisits` needs a per-page count. Add a `page String @default("")`
  column to `SiteVisit` and include it in the unique key
  (`visitorId, day, site, page`), additive migration only. Map the path to the
  page server-side with the same prefixes as the panel's
  `src/mission/config.ts → PATH_TO_PAGE`; landing-site rows keep `page = ""`.
- `featureUses`: count today's successful dubbing jobs, real-time sessions and
  TTS generations from their own tables (whatever already records them).
  "Today" is the `from` the panel sends — 00:00 Asia/Tashkent.
- Run the new queries in the same `Promise.all` as the existing ones.

### A3. Done when

- `npx tsc --noEmit`, eslint on touched files, and `npx jest` pass; extend the
  `PresenceService` test: `action`/`icon` round-trip into `city().people`, and
  a 50 s-old beat is pruned.
- `curl …/v1/admin/city?from=… | jq '.allTime, .today.pageVisits, .today.featureUses'`
  returns numbers.

## B. Web app (th-labs.uz + Studio) — presence heartbeat

Wherever the current presence beat lives (it already sends `visitorId`,
`site`, `path`, `doing`, `pageview`):

1. Beat on **every route change** (with `pageview: true`) and **every 15 s**
   (was 20 s) while the tab is visible.
2. Send `action` + `icon` whenever the user starts something, and clear them
   when it ends. One small helper, called from the existing handlers:

```ts
// presence.ts
let current: { action: string; icon: string } | null = null
export function setActivity(action: string | null, icon?: string) {
  current = action ? { action, icon: icon ?? 'play' } : null
  void beat() // send now, don't wait for the next 15 s tick
}
// in beat(): body = { …existing, action: current?.action, icon: current?.icon }
```

| where | call |
|---|---|
| video upload starts | `setActivity('Uploading a video', 'video')` |
| dubbing starts | `setActivity(\`Dubbing ${src} → ${dst}\`, 'video')` — language codes upper-case, e.g. "UZ → EN" |
| real-time call starts | `setActivity(\`Live call · ${languageName}\`, 'mic')` |
| TTS generate | `setActivity('Generating speech', 'speech')` |
| checkout opened | `setActivity('Buying a credit pack', 'card')` |
| API key created / API page | `setActivity('Creating an API key', 'code')` |
| any of the above finishes | `setActivity(null)` |

Never put an email, file name with personal data, or a user id in `action` —
it is shown on a TV in the office.

## Fallbacks the panel uses until this ships

| field | until then |
|---|---|
| `allTime.revenue` | "—" on the hero and the revenue goal bar |
| `allTime.users` | `GET /users/all-users` count |
| `today.pageVisits` | buildings sized by who is on each page right now ("Busiest now") |
| `today.featureUses` | today's activity-log rows classified by action/path (max 200) |
| `people[].action/icon` | the existing `doing`, else a sentence per page |
