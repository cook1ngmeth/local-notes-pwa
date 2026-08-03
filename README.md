# local-notes

A minimal, local-only progressive web app for taking notes. Notes are stored in the browser with IndexedDB for a much larger per-origin quota; existing localStorage notes migrate automatically. There is no account, server-side database, analytics, or tracking.

Type `---` while writing to insert a line break.

## Run locally

```bash
npm install
npm run dev
```

## Build

```bash
npm run build
```

The production output is written to `dist/`.
