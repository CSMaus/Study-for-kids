# Dragon is watching

A 3D voxel game where a child practises maths. There is a rabbit village, a castle with a dragon, and a sandbox. Every solved task adds blocks to a house. It runs in the browser with no server and no account.

**Play it: https://csmaus.github.io/Study-for-kids/**

![The main screen: the castle with the red dragon on its tower and the menu](docs/readme-menu.png)

| | |
|---|---|
| ![The walk: the rabbit hero in the village in front of the castle, by day](docs/readme-walk-day.png) | ![The same place at night](docs/readme-walk-night.png) |
| The walk in the village, by day | The same place at night |
| ![The atlas book open on the village and castle maps](docs/readme-atlas.png) | ![The sandbox showing 52 − 27 with ice and fire](docs/readme-sandbox.png) |
| The atlas: tap a marker to travel | The sandbox shows 52 − 27: ice is what you have, fire is what you take away |

## What is in it

- **A world to walk around:** the rabbit village, a castle with rooms and a red dragon on its tower, and a camp.
  - what you see holds you: the top of any visible thing can be jumped onto, and nothing invisible stops the hero;
  - the edge of the world is a wattle fence you can see, not an invisible wall;
  - in the east there is a beach with a sea to swim in, and a humpback whale and a sea serpent beyond the rocks;
  - in the west a wicket gate in the village fence opens by itself, and a winding road goes through the wood to the mountain of the dragons;
  - the whole mountain can be climbed: terraces with stairs, nests of scaly eggs, caves, fires, hot springs and a mine with a glowing shaft;
  - three dragons sit on their perches, breathe and turn their heads, and two more fly round the peaks and come down on the crags to rest.
- **Two looks:** the new one with soft blocks and round things, and the old pixel one. The game menu switches between them.
- **A burrow under the old stump by the river.** The action key takes the hero down through the open slit of the stump into a hall with a little river and thick roots.
  - the bridge riddle: the river is seven cells wide, and five boards (1, 2, 3, 4 and 2 cells long) lie on the bank;
  - a board is picked up, carried, put down or laid into the bridge; a board that is too long does not fit;
  - the finished bridge gets its sum burnt into the rail, for example 1 + 2 + 4 = 7, and the hall grows lighter;
  - the poles are thin: without boards the river cannot be crossed dry;
  - the bridge is saved with the castle and is still there when the game is opened again.
- **An atlas book.** Its map takes the hero to any place. The world falls apart into its blocks, and the blocks build the new place. The middle of the trip comes in one of two styles, chosen in the game menu:
  - **Tornado:** the blocks and petals whirl up around the hero;
  - **Portal:** a glowing ring opens a window onto the new place.
- **Trainings:**
  - addition and subtraction;
  - multiplication.

  Each step shows the task with blocks and has a hint. The answer is picked from buttons.
- **Houses:**
  - each solved task adds one part;
  - the red dragon flies down from the castle and watches the building;
  - a wrong answer gets a nudge, and later wrong answers chip blocks off, down to the foundation;
  - the next right answer mends the house;
  - after every wrong answer the example changes, buttons and all.
- **The sandbox:**
  - free building;
  - a solution show: type any example up to 100 and watch it solved step by step, in several ways;
  - the counting blocks are things of the world: sun amber and moon stone for addition, ice and fire for subtraction, wall stone for multiplication, amber treasure shared out for division; each number is carved into its block;
  - «Solve it yourself»: examples of the chosen kind, answered with buttons.
- **Sound:** ambience, effects and music.
- **A page for grown-ups:** homework links and progress.
- **A save page:** moves progress between devices as a file or a QR code.
- **Four languages:** English, Russian, French and Korean.

## Run it

### If you know Node

Node.js 22.12 or newer is required; 24 LTS is recommended.

```sh
git clone https://github.com/CSMaus/Study-for-kids.git
cd Study-for-kids
npm ci --prefix ui-kit
npm ci
npm run dev
```

Then open http://localhost:1273.

### Step by step, from a clean computer

**1. Install Git and Node.js.**

- **Windows.** Open PowerShell and run the two lines below, then close PowerShell and open it again:

  ```powershell
  winget install --id Git.Git -e
  winget install --id OpenJS.NodeJS.LTS -e
  ```

- **macOS.** Open Terminal and run `xcode-select --install`, which gives you Git. Then install Node with the LTS button at https://nodejs.org.

- **Linux** (Ubuntu or Debian):

  ```sh
  sudo apt update && sudo apt install -y git curl
  curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.40.3/install.sh | bash
  source ~/.bashrc
  nvm install 24
  ```

Check: `git --version` and `node --version` each print a version, and Node's is 22.12 or higher.

**2. Get the game and start it.** Run the five commands from "If you know Node" above. They are the same on all three systems.

**3. Play.** Open http://localhost:1273 in Chrome, Edge, Firefox or Safari. To stop the game, press `Ctrl+C` in the terminal.

Next time, run only `npm run dev` inside the `Study-for-kids` folder. After getting new code, run both `npm ci` commands again.

### If something goes wrong

| Problem | Fix |
|---|---|
| `git` or `node` is not found | Open a new terminal. If it still fails, the install did not finish. |
| Node is too old, or `bad option: --experimental-strip-types` | Install Node 24 (step 1). |
| `Port 1273 is already in use` | The game is already running in another terminal. |
| `npm run build:pages` fails on Windows | It uses Unix shell syntax. Run it in Git Bash, which comes with Git. |

## Commands

| Command | What it does |
|---|---|
| `npm run dev` | Starts the game on port 1273 |
| `npm run test` | Runs the tests (on a weak computer add `-- --maxWorkers=1`) |
| `npm run typecheck` | Checks the types |
| `npm run lint` | Runs the linter |
| `npm run build:pages` | Builds the site for GitHub Pages into `dist/` |

## How it fits together

```mermaid
flowchart TD
    M[Menu] --> W[Walk: village, castle, camp]
    A[Atlas book] --> W
    W --> T[Topic plots] --> TR[Trainings and houses]
    W --> SB[Sandbox: building and solution show]
    TR --> E[Training engine: picks examples, checks answers, gives hints]
    E --> P[(Progress in the browser)]
    P <--> S[Save page: file, share, QR code]
    G[Page for grown-ups] -- homework link --> TR
```

## Built with

- **Languages and UI:** TypeScript, React 19, TanStack Router.
- **3D:** three.js (WebGL2).
- **State, translations, styling:** Zustand, i18next, Tailwind CSS.
- **Tooling:** Vite, Vitest.
- **Look:** comes from the UI kit in `ui-kit/`, which has its own `npm ci`.

## Publishing

The workflow `.github/workflows/pages.yml` publishes the site to GitHub Pages. It starts only by hand: Actions, `pages`, Run workflow.

## Documents

In Russian, in `docs/`:

| File | Topic |
|---|---|
| `KIDS-MAP.md` | front end map |
| `KIDS-ENGINE.md` | training engine |
| `KIDS-WORLD.md` | block world |
| `KIDS-CASTLE.md` | castle |
| `KIDS-CASTLE-MAP.md` | castle map |
| `KIDS-TRAINING.md` | trainings |
| `KIDS-SAVE.md` | save format |
| `KIDS-IDEAS.md` | ideas |

## License

GPL-3.0. See `LICENSE`.
