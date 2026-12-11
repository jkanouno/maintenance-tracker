# Paper Trail (frontend)

Expo / React Native app for EECS 497 Team 30. Photograph a repair invoice, check the details,
and keep a maintenance history for every item you own.

Built with Expo SDK 58, Expo Router, TypeScript, `expo-camera`, `expo-image-picker`,
`react-native-svg`, and the Atkinson Hyperlegible font.

## Run it

```bash
npm install
npx expo start
```

- **On your phone:** install **Expo Go**, then scan the QR code shown in the terminal. Use a real
  phone to try the camera.
- **In a browser:** press `w` in the terminal, or run `npm run web`.

## Screens (`src/app/`)

| Route | Screen |
|---|---|
| `(tabs)/index.tsx` | Home: scan button, "Needs your attention", items grouped by property |
| `(tabs)/documents.tsx` | Warranties, ownership papers and receipts, with filters and "Ending soon" |
| `scan.tsx` | Camera with frame guide, flashlight, choose photo, type instead |
| `confirm.tsx` | Check the details read from the photo (flags fields it wasn't sure about) |
| `manual.tsx` | Add a record by hand (only item + description required) |
| `saved.tsx` | Confirmation plus "Remind me to do this again?" |
| `item/[id].tsx` | One item's history: last service, warranty, search, share |
| `settings.tsx` | Text size (Standard / Large / Extra large) |

The Scan tab button opens `scan.tsx` full screen instead of showing a tab.

## Where things live

- `src/data/store.tsx`: app state (React context). In memory only for now.
- `src/data/seed.ts`: example items, records, warranties and reminders for demos.
- `src/services/extraction.ts`: **stub** that returns example invoice fields. Replace with the
  Supabase Edge Function → Amazon Textract call.
- `src/components/ui.tsx`: shared text, buttons, chips, fields and cards.
- `src/components/record-form.tsx`: the form shared by "Check the details" and "Add by hand".
- `src/theme.ts`: colors, font and text sizes.

## Backend

Supabase (database, storage, sign-in) plus an `extract-invoice` Edge Function that calls Amazon
Textract. Everything is in `supabase/`. The setup steps and the phase plan are in
[docs/BACKEND_PLAN.md](docs/BACKEND_PLAN.md).

To use it, copy `.env.example` to `.env.local` and add the project URL and publishable key. Without
keys, the app runs on its built-in demo data.

## Data modes

- **Cloud (keys in `.env.local`):** records, items, documents, reminders and photos save to Supabase
  and survive restarts. A new visitor is signed in anonymously and sees a welcome screen with
  "Set up my home" or "Load example data (for testing)".
- **Demo (no keys):** example data in memory; changes reset when the app restarts.

Settings shows which mode is active.

## Features

- Scan an invoice (Amazon Textract), check the details, save. Or type a record in by hand.
- Items grouped by property; add, edit, move between groups, delete.
- Edit or delete any service record (tap it in the item's history).
- Documents: add warranties, proof of ownership and receipts with a photo; delete them.
- Documents can be edited (tap Edit on a document) as well as added and deleted.
- Reminders: set when saving a record or for a warranty; phone notifications at 9 a.m. on the
  due day (warranties: a week before they end). Mark them done or remove them from Home or the
  item page. Notifications need the phone app, not the web site.
- Settings → Testing → Start over: wipes the account and returns to the Welcome screen.

## Tests

```bash
npm run test:unit      # 10 unit tests for the invoice mapping (no AWS or Supabase needed)
npm run test:backend   # 23 checks against the real Supabase project: saves, edits, deletes and privacy rules
```

`test:backend` uses two throwaway anonymous accounts, deletes their data at the end and never
calls Textract, so it costs nothing. It needs `.env.local`.

## Invoice accuracy test (task G3)

```bash
npm run accuracy -- path/to/invoices
```

The folder needs the invoice photos and a `labels.csv` (`file,vendor,date,total,handwritten`).
It prints accuracy for printed vs. handwritten invoices and saves `results.csv`. See the top of
`scripts/extraction-accuracy.mjs` for details. Scans are capped at 30 per account per day
(`DAILY_SCAN_LIMIT` function secret); raise it before testing more than 30 invoices.

## Not done yet

- Linking an email to the anonymous account (data is tied to that phone/browser until then).
- Stretch goals: shareable history link, household accounts, email forwarding.

## Accessibility notes

- All text goes through `Txt`, so the in-app text-size setting applies everywhere. The phone's own
  text size applies on top of that (capped at 2×).
- Every control is at least 48 pt tall and has a visible label. Icon-only buttons have an
  `accessibilityLabel`.
- Choices use radio/checkbox roles and states so VoiceOver and TalkBack announce them.
- Text colors meet WCAG AA contrast (4.5:1).

## Checks

```bash
npx tsc --noEmit
npx expo lint
npx expo-doctor
```
