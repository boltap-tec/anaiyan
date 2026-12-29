# Anaiyan
Temple fund app: events, tax, loans and cash book. React + Supabase, with an Android shell in `android/` that opens the live site.

- `npm run demo` runs everything locally against an in-browser Postgres (needs `private/seed.sql`)
- `npm test`, `npm run build`
- Import: `python -X utf8 scripts/make_seed.py <workbook.xlsx> <admin mobile>` writes `private/setup.sql`; run it once in the SQL Editor of an empty project. Every login starts with PIN 1234; admins must change it at first sign-in
- Existing project: run `supabase/donations.sql` once in the SQL Editor to add donations (safe to repeat), then `supabase/move_others.sql` to move the `Other` / `Other1` tax entries to donations. Run `supabase/late_tax.sql` once (safe to repeat) to collect old pending tax, `supabase/dec25_received.sql` to record the Dec-25 tax as received from everyone, and `supabase/edit_loan.sql` once (safe to repeat) to correct loan principals, and `supabase/photos.sql` once (safe to repeat) so members can add their own photo
- List order: run `supabase/list_order.sql` once (safe to repeat) so admins can arrange the tax and loan lists; the order is kept for everyone
- Who spent it: run `supabase/spender.sql` once (safe to repeat) **before** putting this version online; cash book entries cannot be saved without it
- Who collected it: run `supabase/collector.sql` once, then `supabase/offline.sql` again (both safe to repeat) **before** putting this version online; tax, donations and loans cannot be saved without it
- Offline work: run `supabase/offline.sql` once (safe to repeat), then switch it on per login with `update public.app_users set offline = true where mobile = '<number>'`. That login keeps a copy of the data on its phone; entries wait there and are sent through `sync_op`, each accepted once
- APK: set `siteUrl` in `android/gradle.properties`, then `gradlew assembleDebug` in `android/`

`private/` holds personal data and is git-ignored. Never commit it, or any Supabase secret key.
