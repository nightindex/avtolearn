# AvtoLearn publication review

Reviewed 26 December 2026. **Public launch clearance remains open.** This record covers the app source, catalog, local Git history and selected public URLs. It does not establish legal compliance or grant permission to redistribute content.

## Privacy and terms

The deployment referenced by the email generator served the [app](https://avtolearn.vercel.app/) but returned HTTP 404 for [privacy](https://avtolearn.vercel.app/privacy) and [terms](https://avtolearn.vercel.app/terms). No corresponding public documents, routes or links were found in the app. No approved operator details or privacy contact were supplied in the reviewed materials.

| Area | Behavior to disclose |
| --- | --- |
| Guest access | Preferences, study history, saved questions, mistakes, drafts and reading progress can persist in the browser. Other people using the same browser profile can see guest progress. Importing guest study data requires a choice and retains the local copy. |
| Accounts | When configured, the login screen requests provider availability from Supabase before sign-in. Google sign-in and optional email authentication use Supabase Auth. The client persists the session. New profiles copy the guest language and theme and can use a display name from account metadata. |
| Learning history | Signed-in profiles sync to Supabase by user ID. The app limits recent history to 100 attempts and retains detailed reviews for up to 10 recent attempts. Other data, including per-question results and saved drafts, has separate storage. These count limits do not set a retention period. |
| Local copies | An active quiz may remain in browser history. Unsynced changes may persist locally for retry. Clearing site data can lose unsynced work and does not delete cloud records. |
| Deletion | The database migration cascades deletion of an auth user to the learner profile. Signing out does not delete the account. No self-service account deletion flow or verified request channel was found. |

Evidence is in [auth](src/auth.ts), [learner sync](src/learner.ts), [profile storage](src/model.ts), [quiz state](src/Quiz.tsx) and the [database migration](supabase/migrations/202612250001_learner_profiles.sql). Live provider settings, logs, backups and account handling were outside this review.

Before publishing, the operator should do the following.

1. Confirm the operator's identity, address and monitored contact. Record the purposes and legal grounds for processing, provider roles, actual hosting regions, transfers, log and backup retention, deletion timelines and any process for minors. Test a request for access, correction or deletion end to end. Review notice and consent obligations under [Uzbekistan's personal data law](https://lex.uz/docs/4396428), especially articles 15, 18–23, 27¹ and 30–31.
2. Approve terms covering who may use the service, account responsibilities, educational use, the unofficial nature of practice scores, permitted use of materials, support, changes and termination. Resolve rights before promising any reuse of the catalog.
3. Publish approved, dated versions in Russian and both Uzbek scripts. Link them from the public entry page and account area. Verify direct access without registration on the final domain, including on mobile. For Google sign-in, check the verified domain and consent screen against [Google's production homepage requirements](https://developers.google.com/identity/verification/authentication-policy-compliance). Google requires the privacy link and describes the terms link as optional.

## Educational materials

No written grant or open licence covering the educational collections was located. Records may exist outside this repository. The bundled font licences cover fonts only.

The comparison used the archived `data/site-data.json` and download tools at commit `be805c7`. Records were matched by ID and compared by exact string equality with the current catalog. Matches indicate provenance. They do not identify the ultimate rights holder.

On 27 December 2026, the [EAvtoTalim](https://eavtotalim.uz/) ticket 65 update added ten questions in three languages, six images and six videos. Ticket 65 temporarily retained question 12095 to supplement its 19 source questions.

On 29 December 2026, EAvtoTalim supplied question 12312 for ticket 65 and four questions for ticket 66. Question 12095 remains in ticket 62. This update added five questions in three languages, four images and four videos. A comparison of all 20 questions in ticket 65 across the three languages also identified a revised image and video for question 12306. Both files were replaced. Include both updates in the rights review.

On 30 December 2026, we imported the fifth question for ticket 66 from [EAvtoTalim](https://new.eavtotalim.uz/tests/templates). Question 12327 uses source records 12327, 12328 and 12329 for Uzbek Latin, Uzbek Cyrillic and Russian respectively. All three share one image and one explanation video. Include these materials in the rights review. [PrepDrive](https://account.prepdrive.uz/topic-tests) topic 519, Qo‘shimcha axborot belgilari, contained the exact question ID, text and answer choices in Uzbek Latin.

On 29 December 2026, [PrepDrive](https://account.prepdrive.uz/tests) listed four questions for ticket 66. None of the five new IDs appeared in the checked topic sets for intersections, mandatory signs, maneuvers, road user duties or vehicle condition. The local assignments are inferred from similar questions. Question 12315 follows PrepDrive’s placement of 11785 under mandatory signs. Questions 12312 and 12318 cover intersections, 12321 covers pedestrian duties and 12324 covers tire condition.

The 29 December 2026 comparison covered 66 EAvtoTalim templates in three languages. It checked 3,912 localized entries and sampled 4,489 distinct media URLs by file size and final 4 KiB. The Uzbek Latin version of question 11709 now uses the numbered image from the source. Question 12101 now uses the video already shared by Russian and Cyrillic Uzbek. The Cyrillic version of question 10981 fills the source placeholder from the Uzbek Latin explanation. Cyrillic question 8032 now uses the version from tickets 11 and 13 in ticket 30 and topic practice. The previous ticket 30 answer IDs remain readable in saved attempts.

| Collection | Evidence and remaining work |
| --- | --- |
| 1,230 questions and 65 templates | The historical exam import identifies EAvtoTalim. Of 1,176 overlapping IDs, 1,089 Uzbek Latin titles and 1,136 nonempty explanations match exactly. Verify the questions, answers, commentary, translations, selection and arrangement across all three banks, including additional questions. |
| 52 lessons | Each lesson contains at least one unchanged block longer than 150 characters from a matching historical topic. The subject download tool references EAvtoTalim. Check authorship and translation rights for every lesson. |
| 286 road signs | All 286 titles and 285 nonempty descriptions match historical sign records associated with EAvtoTalim. Identify official regulatory text separately from editorial explanations, illustrations, recordings and animations. |
| 43 penalty entries | A historical importer used [Golden Pages](https://www.goldenpages.uz/uz/avto/avto_pdd/). None of the current Uzbek Latin titles match the old same-ID title exactly. Confirm independent sourcing from the [official code](https://lex.uz/ru/docs/97661) and check any retained material. The source footer requests an active link when reusing material and written permission for print copies. |
| Media and illustrations | The tracked asset folders contain 1,492 exam files, 305 road sign files and four autodrome files. Check source files, audio, video, illustrations, branding and other images outside those folders separately. Verify whether modification, hosting and repository redistribution are covered. |

[Uzbekistan's copyright law](https://lex.uz/docs/1023494) distinguishes official documents from protected works. Articles 8, 19, 24 and 26 are relevant to official texts, reproduction, translation, online distribution and limited educational uses. Educational purpose alone does not establish permission for this catalog.

For each collection or file set, keep the rights holder, source, covered files and versions, grant or applicable exception, permitted uses, languages, territories, duration, credit requirements and evidence reference. Keep private contracts outside the public repository. Obtain missing rights, replace unsupported material or exclude it from distribution. Review prior distributions separately if necessary.
