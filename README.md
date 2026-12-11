# BillCheck

BillCheck helps everyday people in the US understand and push back on medical bills and insurance denials. Upload a photo or PDF, answer three questions, and get:

- a plain-English, line-by-line explanation of the bill
- flagged problems (duplicates, upcoding, unbundling, services not received, possible No Surprises Act balance billing, missing insurance adjustments, commonly overturned denials), each rated by confidence and estimated dollar impact
- next steps, and an editable, ready-to-send letter (dispute, itemized bill request, insurance appeal, or financial assistance request) with a checklist of what to attach and where to send it
- a tracker with statuses, estimated appeal deadlines and email reminders

Explaining a bill is free. Letters are **$29** each through Stripe Checkout.

> BillCheck is not legal or medical advice. The app says this throughout, never promises a result, and suggests calling the provider or a patient advocate whenever the review is unsure.

## Quick start (demo mode, no accounts needed)

```bash
npm install
cp .env.example .env.local   # BILLCHECK_MOCK=1 is already set
# fill ENCRYPTION_KEY and SESSION_SECRET (any values; see comments in the file)
npm run dev
```

Open http://localhost:3000, click **Try a sample bill**, and go through the whole flow: upload, results, letter, demo payment, PDF download, tracker, delete everything.

In demo mode the app uses a local encrypted file store (`.data/`), recognises the three sample bills instead of calling Claude, uses a fake checkout page, and prints reminder events instead of emailing.

### Sample bills

Three fake documents live in `public/samples/` (generated from `samples/fixtures/*.json` by `npm run samples`). All names and numbers are invented.

| Sample | What it shows |
| --- | --- |
| `er-visit.pdf` | Itemized ER bill: duplicate blood count, unbundled lab panel, possible level-5 upcoding, low-confidence crutches charge |
| `surprise-anesthesia.pdf` | Summary (non-itemized) bill from an out-of-network anesthesiologist at an in-network surgery center: itemized request + No Surprises Act flag |
| `mri-denial.pdf` | "Not medically necessary" MRI denial: appeal letter and 180-day (employer/ACA), 120-day (Medicare) or 60-day (Medicaid) deadline |

## Tests

```bash
npm test         # vitest: upload, analysis, letters, payment, privacy
npm run typecheck
```

## Production setup

1. **Supabase**: create a project, run `supabase/migrations/0001_init.sql` in the SQL editor, and enable **Anonymous sign-ins** (Authentication → Providers). People start anonymously so there is no sign-up wall.
2. **Claude**: set `ANTHROPIC_API_KEY`. The model defaults to `claude-opus-5-5` (override with `ANTHROPIC_MODEL`). Bills are sent as PDF or image input and returned as structured output; photos are read directly by the model.
3. **Stripe**: set `STRIPE_SECRET_KEY`, and add a webhook to `https://<your-domain>/api/stripe/webhook` for `checkout.session.completed` and `checkout.session.async_payment_succeeded`, then set `STRIPE_WEBHOOK_SECRET`.
4. **Resend**: set `RESEND_API_KEY` and `REMINDER_FROM_EMAIL` on a verified domain.
5. **Vercel**: import the repo, set the env vars from `.env.example` (with `BILLCHECK_MOCK` unset), and set `CRON_SECRET`. `vercel.json` schedules the daily purge and reminder jobs.

### Pricing

Change `DEFAULT_LETTER_PRICE_CENTS` in `src/config/pricing.ts`, or set `LETTER_PRICE_CENTS` per environment.

## Privacy and safety design

- **Encryption**: uploads and everything extracted from them are encrypted with AES-256-GCM (`ENCRYPTION_KEY`) before storage. Database rows only keep non-sensitive bookkeeping columns in plain text.
- **Row-level security**: every table and the `uploads` storage bucket are limited to the owner. Users can't mark their own letters as paid; only the Stripe webhook (service role) can.
- **30-day auto-delete**: unsaved cases, their uploads and letters are deleted by `/api/cron/purge`. "Keep this case" turns the timer off.
- **Delete everything**: `/privacy` removes all cases, files, letters and the anonymous account in one click.
- **No bill contents in logs**: `src/lib/log.ts` only accepts an allowlist of ids and counts, and logs error codes, never error messages.
- **Minimal sharing**: Stripe receives only a generic product name and ids; reminder emails contain no bill details.
- **Grounded output**: the model is told never to invent codes or laws. Deterministic rules (`src/lib/analysis/rules.ts`) catch duplicates, unbundling, missing insurance, non-itemized bills and No Surprises Act situations; AI flags pointing at nonexistent lines are dropped and dollar estimates are capped. Letters cite only a small fixed set of real rules.

## Layout

```
src/app/            pages and API routes (Next.js App Router)
src/lib/analysis/   Claude extraction, demo stand-in, rule engine
src/lib/letters/    letter templates and PDF rendering
src/lib/store/      Supabase and local stores (same interface)
src/lib/service.ts  business logic used by the routes and tests
supabase/           database schema and RLS policies
tests/              vitest suites
```

## Known limits / next steps

- Anonymous sessions live in one browser. Adding "save with email" (Supabase account linking) would let people open their cases on another device.
- Appeal deadlines are estimates from typical federal rules; the denial letter's own date always wins, and the UI says so.
- HEIC photos are converted to JPEG in the browser; on browsers that can't decode HEIC the upload asks for a different format.
