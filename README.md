# Arts alive — Blaze 8.0 | Faded Papyrus

Official student competitions, live leaderboard, and results portal for **Arts alive — Blaze 8.0** (*FADED PAPYRUS: Traces Of a Silenced Brilliance · ಮರುಧ್ವನಿ*), hosted Dec 4–7, 2026 at **Ansariya Campus, Sullia**.

## Highlights
- **Live Championship Standings**: Real-time house points, zone breakdowns, and medal counts for **DER ZENIX** and **DER ZORVEX**.
- **19+ Competitions Pre-Loaded**: Upper Zone, Higher Zone, Lower Zone, and General Ensembles (*Burdha, Mala, Kissa Paat, Nasheeda*).
- **34 Contestant Digital Passes**: Instant lookup by Chest Number (`201`–`217`, `301`–`309`, `401`–`408`) or student name.
- **Organizer Result Desk (`/admin`)**: Passcode-protected desk (`ADMIN_PASSCODE`, default `blaze8`) to publish podium winners, add events, assign student houses, and sync with Supabase (`eeantqytjlswoshcxfen`).

## Local Development

```sh
bun install
bun run dev
```

## Supabase Cloud Setup

Run [`supabase/setup_fest_tables.sql`](./supabase/setup_fest_tables.sql) once in your Supabase SQL Editor (`eeantqytjlswoshcxfen`), then click **Sync Now** in `/admin`.
