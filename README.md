# Block Math

A site where a child practises addition, subtraction and multiplication. Every solved task adds blocks to a house in a 3D village.

**Open the site: https://csmaus.github.io/Study-for-kids/**

| | |
|---|---|
| ![The village with two built houses](docs/readme-village.png) | ![A finished house with its garden](docs/readme-house.png) |
| The village: topic plots and the houses built so far | A finished house |
| ![A step of the multiplication lesson](docs/readme-lesson.png) | ![The village at night](docs/readme-village-night.png) |
| A lesson step: the blocks show the task | The village at night |

## What is in it now

- Two topic plots: addition and subtraction, and multiplication.
- Lessons. Each step shows the task with blocks, takes a number as the answer and has a hint.
- Houses. Each solved task adds one part of a house. A topic has a house for the lesson and a house for home.
- A sandbox for free building.
- A page for grown-ups. It makes a homework link, checks the final code the child reports and shows what has been done.
- A save page. The progress goes to another device as a file, through the share menu or as a QR code, and comes back from a file, pasted text, a picture of the code or the camera.
- Four languages: Russian, English, Korean and French.
- No server and no account. Everything stays in the browser of the device.

## How it fits together

```mermaid
flowchart TD
    V[Village] --> T1[Plot: addition and subtraction]
    V --> T2[Plot: multiplication]
    V --> SB[Sandbox]

    T1 --> L[Lesson]
    T2 --> L
    T1 --> HA[House for the lesson]
    T2 --> HA
    T1 --> HB[House for home]
    T2 --> HB

    G[Page for grown-ups] -- homework link --> HB
    HB -- final code --> G

    L --> E[Lesson engine: picks examples, checks answers, gives hints]
    HA --> E
    HB --> E

    E --> W[3D block world]
    E --> P[(Progress in the browser)]
    P --> V
    P <--> S[Save page: file, share, QR code, camera]
```

## Built with

TypeScript, React, TanStack Router, three.js, Zustand, i18next, Tailwind CSS, Vite and Vitest. The look comes from the UI kit in `ui-kit/`. QR codes are drawn with `qrcode-generator` and read with `jsqr`.

## Run it locally

```sh
cd ui-kit && npm ci && cd ..
npm ci
npm run dev
```

The dev server opens on http://localhost:1273.

| Command | What it does |
|---|---|
| `npm run dev` | Starts the dev server |
| `npm run test` | Runs the tests |
| `npm run typecheck` | Checks the types |
| `npm run lint` | Runs the linter |
| `npm run build:pages` | Builds the site for GitHub Pages into `dist/` |

## Publishing

The workflow `.github/workflows/pages.yml` publishes the site to GitHub Pages. It starts only by hand: Actions, `pages`, Run workflow.

## Documents

The documents are in Russian.

- `docs/KIDS-MAP.md`: the map of the front end
- `docs/KIDS-ENGINE.md`: the lesson engine
- `docs/KIDS-WORLD.md`: the block world
- `docs/KIDS-SAVE.md`: the save format

## License

GPL-3.0. See `LICENSE`.
