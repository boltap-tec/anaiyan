# Anaiyan
Temple fund app: events, tax, loans and cash book. React + Supabase, with an Android shell in `android/` that opens the live site.

- `npm run demo` runs everything locally against an in-browser Postgres (needs `private/seed.sql`)
- `npm test`, `npm run build`
- Import: `python -X utf8 scripts/make_seed.py <workbook.xlsx> <admin mobile>` writes `private/setup.sql`; run it once in the SQL Editor of an empty project. Every login starts with PIN 1234; admins must change it at first sign-in
- APK: set `siteUrl` in `android/gradle.properties`, then `gradlew assembleDebug` in `android/`

`private/` holds personal data and is git-ignored. Never commit it, or any Supabase secret key.
