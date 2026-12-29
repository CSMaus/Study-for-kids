# Dragon is watching

A 3D voxel game where a child practises addition, subtraction, multiplication and division. The child walks around a rabbit village, a castle and a mountain of dragons, and every solved task adds blocks to a house. It runs in the browser with no server and no account, in English, Russian, French and Korean.

**Play it: https://csmaus.github.io/Study-for-kids/**

![The main screen: the castle with the red dragon on its tower and the menu](docs/readme-menu.png)

| | |
|---|---|
| ![The walk: the rabbit hero in the village in front of the castle, by day](docs/readme-walk-day.png) | ![The same place at night](docs/readme-walk-night.png) |
| The walk in the village, by day | The same place at night |
| ![The atlas book open on the whole map, by day](docs/readme-atlas.png) | ![The same map as a star atlas, at night](docs/readme-atlas-night.png) |
| The atlas by day: tap a marker to travel | The atlas at night |
| ![The home of the dragons in the mountain: three red dragons, nests with eggs, a waterfall](docs/readme-dragon-home.png) | ![The sandbox showing 52 − 27 with ice and fire](docs/readme-sandbox.png) |
| The home of the dragons | The sandbox shows 52 − 27: ice is what you have, fire is what you take away |

All features and controls: [docs/FEATURES.md](docs/FEATURES.md).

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
    M[Menu] --> W[Walk: village, castle, camp, dragons, sea]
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

## Inspired by

Learning games from MIT:

| Game | What inspired this one |
|---|---|
| [Lure of the Labyrinth](https://education.mit.edu/project/lure-of-the-labyrinth/) (MIT Education Arcade) | Maths is the action itself. Nobody explains the rule of a puzzle, the child finds it by trying. It is the main model for the burrow. |
| [Shadowspect](https://education.mit.edu/project/shadowspect/) (MIT Playful Journey Lab) | Geometry with solid shapes and their shadows, where one puzzle can have several right answers. |
| [Scratch](https://scratch.mit.edu) (MIT Lifelong Kindergarten) | Free building and learning by making things. |

The [MIT archive of learning games](https://education.mit.edu/archive/) was studied too.

Other learning games:

| Game | What inspired this one |
|---|---|
| DragonBox Numbers and Big Numbers | Numbers are things one can join, split and compare. |
| [PhET Interactive Simulations](https://phet.colorado.edu) (University of Colorado Boulder) | Maths one can see: multiplication as a rectangle, equality as a balance. |
| Prodigy Math | Tasks live inside an adventure. |

Games that inspired the world and its feel: The Legend of Zelda, Fable, Minecraft, Animal Crossing, Astro Bot, Genshin Impact and Pokopia.

## Publishing

The workflow `.github/workflows/pages.yml` publishes the site to GitHub Pages. It starts only by hand: Actions, `pages`, Run workflow.

## Documents

What is in the game, in English: [docs/FEATURES.md](docs/FEATURES.md). The rest is in Russian, in `docs/`:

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
