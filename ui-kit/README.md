# UI kit

The component library the app is built on, and the one place its look is set. This is a copy of the kit of the adult site (`web-3d-explore`, `math/web-math-fr/ui-kit`, commit `d84e47654ac161fe083a2aeb4650ce5e3ecc1cce`, read 17 December 2026), with one case, `pixel_art_cute`.

## What it is

A shadcn project on Radix primitives, with Tailwind for every style. The look is not in the
components: it is in the scripts under `config/`, one per concern (colours, type, text, page, top
bar, buttons, tabs, sliders, inputs, panels, plots, motion). Every structural choice in them is
a word from a typed union, so an editor completes the allowed words and a wrong one fails to
compile, and every field carries a comment saying what it changes. `build/theme.ts` renders those
scripts into `src/theme.css` and `src/themes.css`, and those generated sheets are what the app ships.
The components carry no structural choice of their own, so a config change is the whole change.

## What differs from the adult kit

- `config/case.ts`, `cases.ts`, `shipped.ts` name one case, `pixel_art_cute`; `base` and `edge_light` stay because the case starts from them. There is no switch between cases.
- `config/pixel_art_cute/colours.ts` opens the page light.
- `config/pixel_art_cute/type.ts` and `src/index.css`: the fonts are packages (Nunito, Pixelify Sans, DotGothic16, Geist), so no font is loaded from another address.
- `src/index.ts` has no kitten; `src/components/kitten.tsx` and `src/assets/` are not copied (the pictures have no recorded licence).
- Not copied: Storybook, `src/stories/`, `build/package.ts` and the package build, `config/old_code/`, `config/webpaut/`, `samples/`.

## Layout

- `config/` - The scripts to edit, one folder per design (a case); `case.ts` names the case in use,
  `cases.ts` lists them, `kinds.ts` holds the types.
- `build/theme.ts` - Renders the config into the two sheets. Run `npm run theme` in the app's folder (or here).
- `build/dev.ts` - The dev-server plugin: the sheets regenerated on save.
- `src/components/ui/` - Files from the shadcn registry, with relative imports so they work from
  a consuming project.
- `src/components/pieces.tsx` and `controls.tsx` - The kit's own elements.
- `src/preview/Gallery.tsx` - Every element under the current config; the app shows it at `/kit` in development.
- `src/index.ts` - Everything the app imports, by the alias `@kit`.
- `src/index.css` - Tailwind, the registry's base styles, the fonts and the generated theme, in that order.

## Using it from the app

The alias `@kit` points at `ui-kit/src`, `src/styles.css` of the app imports `ui-kit/src/index.css` and
has one `@source` line pointing Tailwind at the kit. The kit has its own `package.json` and `node_modules`:
run `npm install` in `ui-kit/` as well as in the root.
