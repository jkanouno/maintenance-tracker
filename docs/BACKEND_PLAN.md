# Paper Trail — Backend Plan

Team 30 · written Nov 10, 2026 · owners: Extraction & Backend subteam (JK, JB), with App (BG, JS)

## Status (Nov 18, 2026)

| Phase | Status |
|---|---|
| 1. Stand it up | **Done.** Project, schema, storage, function and Textract keys are live. |
| 2. App on real data | **Done.** Store loads/saves through `src/services/api.ts`; photos upload to storage. |
| 3. Extraction accuracy | **Script ready:** `npm run accuracy -- <folder>`. Needs the ≥ 50-invoice set. |
| 4. Reminders that notify | **Done.** Local notifications via `expo-notifications`; reminders can be marked done. |
| 5. Accounts and polish | Documents add/edit/delete done. Daily scan cap (30) added. **Not done:** email linking. |

## Goal

Replace the app's in-memory demo data with a real backend that:

1. **Keeps each user's records private and saved** across app restarts (R12).
2. **Reads invoice photos** with Amazon Textract so capture takes ~20 s (R1, R2).
3. **Stores photos and documents** next to the item they belong to (R5, R7).
4. **Supports reminders** for warranties and routine service (R8).

## Architecture

```
Expo app (phone)
  │  publishable key + user session (anonymous sign-in for now)
  ▼
Supabase
  ├─ Auth ............ who the user is
  ├─ Postgres ........ properties, items, service_records, documents, reminders, invoice_scans
  │                    row-level security: every row is visible only to its owner
  ├─ Storage ......... private buckets "invoices" and "documents", one folder per user
  └─ Edge Function ... extract-invoice
                         │ runs as the calling user (RLS still applies)
                         ▼
                       Amazon Textract AnalyzeExpense  (AWS keys stay server-side)
```

Capture flow:

```
take photo → upload to invoices/<user>/<scan>.jpg → insert invoice_scans row
→ invoke extract-invoice → Textract → map fields + flag low confidence + suggest item
→ app shows "Check the details" → user saves → service_records row (linked to scan_id)
```

## What's already built (this commit)

| Path | What it is |
|---|---|
| `supabase/config.toml` | Supabase CLI project config. Anonymous sign-ins turned on for testing. |
| `supabase/migrations/20261110000000_initial_schema.sql` | Tables, indexes, grants, row-level security, storage buckets + policies, `seed_demo_data()` |
| `supabase/tests/database/rls.test.sql` | pgTAP tests: users can't see or modify each other's data; signed-out requests are refused |
| `supabase/functions/extract-invoice/index.ts` | Edge Function: loads the scan, downloads the photo, calls Textract, saves the result |
| `supabase/functions/extract-invoice/textract.ts` | Textract AnalyzeExpense call |
| `supabase/functions/extract-invoice/mapping.ts` | Turns Textract output into app fields; date/money parsing; item suggestion |
| `supabase/functions/extract-invoice/mapping.test.ts` | 8 unit tests (all passing) |
| `src/lib/supabase.ts` | App's Supabase client (only created when keys are configured) |
| `src/services/api.ts` | Data access functions: sign-in, fetch everything, create item/record/reminder, scan invoice |
| `src/services/extraction.ts` | Uses the real function when Supabase is configured, otherwise the demo stub |
| `.env.example`, `supabase/functions/.env.example` | Where keys go |

**Not done yet:** the app's store (`src/data/store.tsx`) still keeps data in memory. Phase 2 moves it onto `api.ts`.

## Data model

| Table | Key columns | Notes |
|---|---|---|
| `properties` | name | "Home · 412 Maple St", "Vehicles" |
| `items` | property_id, name, location | Furnace, Family car… |
| `service_records` | item_id, service_date, vendor, cost, work, paid_by_warranty, photo_path, source, scan_id | One repair or service |
| `documents` | item_id (optional), kind, title, expires_on, covers[], remind, file_path | Warranties, titles, receipts |
| `reminders` | item_id, label, due_on, source_record_id, done_at | "Clean the dryer vent" |
| `invoice_scans` | photo_path, status, result, raw | Every photo sent to Textract. Comparing `result` with the saved record measures accuracy (R2, task G3). |

Every table has `owner_id` (defaults to the signed-in user) and `created_at`.
Insert/update policies also check that the item or property you attach a row to is yours.

## Security decisions

- **Keys:** the app only has the **publishable** key. AWS keys and any Supabase secret key live in function secrets.
- **Row-level security** on every table, written in Supabase's recommended form `(select auth.uid()) = owner_id` with `to authenticated`.
- **Signed-out (anon) role** has no table privileges at all.
- **Storage** buckets are private; files must be under a folder named after the user's id. Photos are shown with short-lived signed URLs (`photoUrl()` in `api.ts`).
- **Edge Function** uses `withSupabase({ auth: 'user' })`, so it can only read the caller's scan, photo and items.
- **Anonymous sign-in** lets testers use the app without making an account. Risk: if they delete the app, their data is lost. Phase 5 adds "save your records with your email" (links the anonymous account).

## Phases

Dates fit the existing Gantt chart: testing runs through 11/17 and the project freezes 12/4.

### Phase 1 — Stand it up (Nov 10–12) · JK, JB
- [ ] Create the Supabase project (free tier). Share access with the team.
- [ ] `npx supabase login` → `npx supabase link --project-ref <ref>` → `npx supabase db push`
- [ ] Dashboard → Authentication → enable **Anonymous sign-ins** (config.toml only covers local).
- [ ] Create an AWS IAM user with only `textract:AnalyzeExpense`. Put its keys in `supabase/functions/.env`, then `npx supabase secrets set --env-file supabase/functions/.env`.
- [ ] `npx supabase functions deploy extract-invoice`
- [ ] Each developer: copy `.env.example` → `.env.local` with the URL and publishable key.
- [ ] Run the RLS tests (`npx supabase test db`, needs Docker Desktop running for the local stack).

**Done when:** scanning a real invoice in Expo Go returns real vendor/date/total on the Check the details screen.

### Phase 2 — App on real data (Nov 12–16) · BG, JS (+ JB for review)
- [ ] On launch: `ensureSession()`, then `fetchSnapshot()` into the store. Show a loading state and a friendly retry message if offline.
- [ ] Replace store actions with `api.ts` calls (`createItem`, `createRecord`, `createReminder`, `setDocumentReminder`). Update the screen immediately, roll back with a message if the save fails.
- [ ] Capture flow: keep `scanId` and `photoPath` from `scanInvoice()` and pass them to `createRecord()`.
- [ ] Item history: show photos with `photoUrl(path)`.
- [ ] Settings: "Load example data" button → `loadDemoData()` (for usability sessions).
- [ ] After the schema settles: `npx supabase gen types typescript --project-id <ref> --schema public > src/data/database.types.ts` and use `createClient<Database>`.

**Done when:** records, items and reminders survive closing and reopening the app.

### Phase 3 — Extraction accuracy (Nov 12–17) · JK, JB (task G3)
- [ ] Run the held-out invoice set (≥ 50, from task C4) through the function.
- [ ] Compare against hand labels: % correct for vendor, date, total, printed vs handwritten (R2 targets: 85% / 60%).
- [ ] Tune `CONFIDENCE_THRESHOLD` and the item keywords in `mapping.ts`. Add a unit test for each failure you fix.
- [ ] If handwriting is far below 60%, try a vision-capable AI model as a fallback inside the same function. The app doesn't change.

**Done when:** accuracy numbers are in the Test/Debug Report.

### Phase 4 — Reminders that notify (Nov 16–20) · BG
- [ ] Add `expo-notifications`. Ask for permission the first time a reminder is set, explaining why.
- [ ] Schedule a local notification for each reminder and for warranties with `remind = true` (7 days before `expires_on`).
- [ ] Mark reminders done (`done_at`) from the item screen.

**Done when:** a reminder set for tomorrow shows up as a phone notification (R8 device test).

### Phase 5 — Accounts and polish (Nov 19 – Dec 4) · all
- [ ] "Keep your records safe" screen: link an email to the anonymous account.
- [ ] Add documents (warranty photo + expiry date) using the `documents` bucket.
- [ ] Delete a record / item; delete an account and its files.
- [ ] Stretch: shareable read-only history (R13); household sharing (R14) needs a `households` + `household_members` table and RLS change from `owner_id` to membership.

## Requirement coverage

| Requirement | Backend piece |
|---|---|
| R1 fast capture | One upload + one function call. Measure time from shutter to Check the details. |
| R2 accurate reading | Textract + `mapping.ts`; `invoice_scans` stores results for evaluation |
| R3 easy correction | `unsure` list flags low-confidence fields |
| R5 file by item | `items` table; item suggestion from vendor history and keywords |
| R6 find past service | `service_records_item_idx` (item, date) |
| R7 documents with items | `documents` table + private bucket |
| R8 reminders | `reminders` table; notifications in Phase 4 |
| R12 privacy | RLS on every table and bucket; `rls.test.sql` |

## Commands

```bash
# Database
npx supabase db push                      # apply migrations to the hosted project
npx supabase migration new <name>         # new schema change (never edit an applied migration)
npx supabase test db                      # RLS tests (local stack, needs Docker)

# Edge Function
npx supabase functions deploy extract-invoice
npx supabase secrets set --env-file supabase/functions/.env
npx deno test supabase/functions/extract-invoice/     # mapping unit tests (no AWS needed)

# App
npx tsc --noEmit && npx expo lint
```

## Risks

| Risk | Plan |
|---|---|
| Textract cost | Check AWS's current free tier and pricing before running the 50-invoice set. Keep one IAM user with a billing alert. |
| Handwritten invoices read poorly | Confirm screen already flags uncertain fields; AI-model fallback in Phase 3 if needed. |
| Testers lose anonymous data | Use "Load example data" for sessions; email linking in Phase 5. |
| No Docker on some laptops | Work against the hosted project; run RLS tests on one machine with Docker Desktop. |
| Schema changes break the app | Every change is a new migration file reviewed in a PR; regenerate types after. |
