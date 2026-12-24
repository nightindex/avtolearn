# AvtoLearn

Driving theory practice in Russian and Uzbek (Latin and Cyrillic). Includes timed exams, ticket practice, mistake review, progress history, road signs, lessons and fines.

## Local development

Use Node.js 22.12+ and npm. Run from the repository root.

```sh
npm ci
npm run dev
```

Open http://127.0.0.1:5178. Learner progress is stored in local storage for the current browser and origin.

## Build and publish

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
