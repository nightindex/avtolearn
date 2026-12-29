# AvtoLearn

Driving theory practice in Russian and Uzbek (Latin and Cyrillic). Includes timed exams, ticket practice, mistake review, progress history, road signs, lessons and fines.

## Local development

Use Node.js 22.12+ and npm. Run from the repository root.

```sh
npm ci
npm run dev
```

Open http://127.0.0.1:5178. Guest progress stays in this browser. Signed-in learners sync with Supabase when configured.

## Build and publish

See the [privacy, terms and educational content review](RELEASE-REVIEW.md) for open publication issues. The catalog check verifies data integrity and file availability only.

```sh
npm run check
npm run build
npm run preview
```

Serve the entire `dist/` directory at the web root. Preview runs at http://127.0.0.1:4178. Allow roughly 2.1 GB for the production files, including videos.

## Project layout

- `src/` contains the React and TypeScript application, translations and styles.
- `public/catalog/` contains the authoritative JSON question banks, ticket index, reference data, lessons and logo.
- `public/assets/` holds shared learning media. Multiple translations can reference the same file. Check references before replacing shared media.
- `tools/check-catalog.mjs` checks question integrity, ticket references and media availability during the build.
- `DESIGN.md` describes the visual system.

## Compare tickets with EAvtoTalim

Run `npm run audit:catalog` from the project root. The live audit needs Python 3.10+, Chrome and the Python packages installed by `python -m pip install playwright requests`. Sign in through the Chrome window and leave the dashboard open. The tool reads available templates in all three languages without submitting answers. It uses a temporary browser session and keeps the downloaded questions, media fingerprints and `report.json` in the Git-ignored `.catalog-audit/` directory.

The audit checks ticket membership and order, titles, answer IDs and grading, explanations, topic membership and media. It reports unexpected differences with a nonzero exit code and leaves the app catalog unchanged. It matches translations by their positions within the source ticket and uses Uzbek Latin IDs for shared progress. Review any order changes before importing updates. The comparison normalizes whitespace, the source placeholder in question 10981 and the known Cyrillic variant of question 8032 in ticket 30.

| Command | Behavior |
| --- | --- |
| `npm run audit:catalog` | Fetch fresh questions and compare media sizes and SHA-256 hashes of the last 4 KiB. Changes earlier in a same-size file can go undetected. |
| `npm run audit:catalog -- --full` | Download and hash all media in full. This uses several GB of bandwidth. |
| `npm run audit:catalog -- --resume` | Continue an interrupted audit using already saved tickets and media checks. Repeat `--full` for a full audit. |
| `npm run audit:catalog -- --offline` | Compare the current local catalog against the previous snapshot with Python alone. |

Run `npm run check` and `npm test` after applying changes. Keep answer IDs from retired variants in `legacyIds` on the corresponding answer so that saved attempts still display the original selection.


## Login and guest access

Open `/` or `/login` to view the sign-in page. Guest access opens `/home` and retains the existing local learner profile. Direct study links remain public. Vercel serves index.html for app routes on refresh. Old hash bookmarks are converted automatically.

## Connect a Supabase project

1. Apply [the database migration](supabase/migrations/202612250001_learner_profiles.sql) once in the target project's SQL editor or through your Supabase migration workflow. It creates the `learner_profiles` table, owner-only policies and revision trigger. Keep row level security enabled.
2. Copy `.env.example` to `.env.local`. Enter the project URL in `VITE_SUPABASE_URL` and the browser publishable key in `VITE_SUPABASE_PUBLISHABLE_KEY`. Never put a secret key, service role key, database password or Google client secret in a Vite variable. Restart Vite. With these variables unset the guest path still works.
3. The launch UI offers guest access and checks Supabase Auth settings for Google availability. Email forms are hidden by default. This does not disable the provider in Supabase. Before a Google-only launch, check for existing email users and their access before disabling the email provider in the dashboard. To offer password login later, enable the provider, configure SMTP, test confirmation and recovery, and rebuild with `VITE_ENABLE_EMAIL_AUTH=true`.
4. Set the Auth site URL to the production origin. Allow the exact app root and the recovery URL for each environment. Local development uses `http://127.0.0.1:5178/` and `http://127.0.0.1:5178/?recovery=1`. Use the corresponding HTTPS URLs on your deployed domain. Open confirmation and reset links in the same browser that requested them so the PKCE verifier is available.
5. Configure [Google OAuth](https://supabase.com/docs/guides/auth/social-login/auth-google) as a web client. Add the app origin to Google and use the callback URL shown by the Supabase Google provider as the authorized redirect URI. Enter the Google client ID and secret in Supabase Auth and enable the provider.
6. Set both public Vite variables for the intended Vercel environments and rebuild. The build command is `npm run build`, output directory `dist`. The app consumes callback query parameters at the root before navigating to a clean path. No server-side admin key is needed.

## Account emails

Edit the copy and layout in `tools/build-emails.mjs`, then run `node tools/build-emails.mjs`. Open [the local preview](supabase/templates/preview.html) in a browser to compare the three messages in Russian, Uzbek Latin and Uzbek Cyrillic. The theme and language selectors affect only the example. Preview links stay local.

Deploy the public images to the site's production origin before publishing the emails. The generator uses `https://avtolearn.vercel.app/`. To publish, use **Copy subject** and **Copy HTML** in the preview for each matching Supabase Auth template. Both controls copy the multilingual template with its live placeholders. Committing these files alone does not update a hosted Supabase project.

## Account behavior and verification

Before opening registration, set the Supabase Auth minimum password length to 15 to match the registration and reset forms. Existing login passwords remain accepted by the UI. Confirm email verification, rate limits, SMTP delivery and recovery with a test account.

Only use the project's public `sb_publishable_` key in the browser. Changing the Supabase project also requires updating the exact HTTPS origin in the `connect-src` policy in `vercel.json`. Keep OAuth client secrets and SMTP passwords in Supabase.

- The authenticated user ID owns one versioned profile containing preferences, answers, bookmarks, mistake history, ticket results, the most recent 100 attempts, topic and full-bank sessions, and lesson reading progress. An in-flight timed exam stays in browser history.
- Guest import is opt-in. Existing account answers and drafts take precedence. The local guest copy remains visible to people using the same browser. A guest profile is offered once per account on that browser.
- Cloud writes are debounced for 400 ms. Pending changes use an account-specific local retry record. The app checks for newer revisions on focus, reconnect and every 30 seconds while visible. Concurrent edits merge independent items. Overlapping edits to a single answer or draft favor the last writer. Profile snapshots are limited to 2 MiB. This is learner-managed study data, not certified exam evidence.
- Run `npm test` to execute the merge tests and the migration in disposable PGlite with simulated Supabase roles. Run `npm run build` for type checking, catalog validation and the production build.
- Before launch, verify real email delivery, confirmation, password recovery, Google redirect, session restoration, sign-out, guest import and two-device sync against the configured project. Confirm that a second user cannot access the first user's profile.
