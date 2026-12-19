/**
 * the kit. a project imports what it needs from here, points tailwind at this
 * folder with one @source line, and imports src/index.css once.
 */
export { Button, buttonVariants } from "./components/ui/button";
export { Input } from "./components/ui/input";
export { Textarea } from "./components/ui/textarea";
export { Badge } from "./components/ui/badge";
export { Separator } from "./components/ui/separator";
export { Switch } from "./components/ui/switch";
export { Tabs, TabsContent, TabsList, TabsTrigger } from "./components/ui/tabs";
export { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "./components/ui/tooltip";
export { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "./components/ui/card";
export { Label as FormLabel } from "./components/ui/label";
// the controls (Chips, Choices, Swatch, Field, Slider) are not here: the slider is a library of its own (about 22 KB with its collection), and a module that is named here is in the pack of the
// first page whether it is used or not, so what needs them takes them by their own file (`@kit/components/controls`), with the page that is loaded on demand
export { Band, Banner, Brand, BrandInner, Caption, CaseSwitch, Counter, Display, Figure, Furniture, Heading, Hero, HeroPanel, IconCard, Label, LanguageSwitch, Lede, ModeSwitch, Page, PaletteSwitch, Panel, PanelHead, Plot, Readout, Screen, Screens, ScrollHint, SearchButton, Share, SideNav, SideNavLink, SkipLink, Strip, Tag, Text, TextLink, ThemeSwitch, TopBar, TopBarDivider, TopBarLink, Verdict } from "./components/pieces";
export { Actions, Cells, Dots, Notice, SidePanel, Stack, Stage, StageLabel, StageSay, StageTitle, StageWorld, SwitchRow, TaskPanel, ToolBar, ToolButton, ToolHelp } from "./components/stage";
// the elements of the castle (castle-steps, castle-map, walk-pad) are not here: the page of the castle takes them by their own files (`@kit/components/castle-steps` and the others), so that
// they come with its pieces that are loaded on demand and not with the pack of the first page
export { EdgeFigure, LineFigure, SolidFigure } from "./components/figures";
export { arc, arrow, axes, box, circle, fit, loop, plot, poly, seg, type Pt } from "./lib/motifs";
export { SOLID_KINDS, SOLID_NAMES, type SolidKind } from "./lib/solids";
export { FractalBackground, OBSTACLE } from "./components/fractal";
export { FIGURE_KINDS, FIGURE_NAMES, type FigureKind } from "./lib/figures";
export { applyMode, currentMode, readMode, saveMode, useMode, useModeChoice, watchMode, MODE_KEY, type Mode } from "./lib/mode";
export { applyPalette, currentPalette, readPalette, savePalette, usePalette, usePaletteChoice, watchPalette, PALETTE_KEY } from "./lib/palette";
export { theme as kitTheme, CASE as KIT_CASE, CASE_NAMES as KIT_CASES, caseLight } from "../config/index.ts";
export { SHIPPED as KIT_SHIPPED, CASE_KEY } from "../config/shipped.ts";
export { caseLabel, caseLabels, chooseCase, pickCase, CASE_ROUTE, CASE_SELECT_SHOWN } from "./lib/case";
// the preview gallery (`@kit/preview/Gallery`) is not here either: it draws every element of the kit, the castle's among them, with the slider's library, and the pack of the first page would
// carry all of that. the page of development that shows it takes it by its own file, on demand
export { cn } from "./lib/utils";
