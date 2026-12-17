import ts from "typescript";

/**
 * the rules of code for the files of a page: no long dash and no address to the reader in any file; in a scene
 * file also no timer, no value kept from an earlier frame, and no tuning number in the body of a function
 */
const LONG_DASH = /[–—]/;
const ADDRESS = /(^|[^\p{L}])(you|we|вы|мы)([^\p{L}]|$)/iu;
const TIMERS = new Set(["setTimeout", "setInterval", "requestAnimationFrame"]);
const KEPT = /^(prev|previous|last|was)([A-Z_]|$)/;
// the numbers a body may use without naming them
const PLAIN = new Set([0, 1, 2]);

export type Kind = "scene" | "story" | "route";

function lineOf(file: ts.SourceFile, node: ts.Node): number {
  return file.getLineAndCharacterOfPosition(node.getStart(file)).line + 1;
}

const inBody = (node: ts.Node): boolean => {
  for (let up = node.parent; up; up = up.parent) if (ts.isFunctionLike(up)) return true;
  return false;
};

// the names under which a file writes a text a reader sees: a step's text, a label, a line above the picture, the name of a control
const TEXT_NAMES = new Set(["say", "text", "label", "title", "where", "job", "lead", "question", "placeholder", "aria-label"]);
// a single short word of a formula or a symbol is not a text of the page
const SYMBOLS = /[\\^_=/{}()'+*]/;
const SHOWN_MOST = 60;

/** the words of a literal, or null when the node is not one; a template gives its fixed parts */
function wordsOf(node: ts.Node | undefined): string | null {
  if (!node) return null;
  if (ts.isStringLiteralLike(node)) return node.text;
  if (ts.isTemplateExpression(node)) return [node.head.text, ...node.templateSpans.map((s) => s.literal.text)].join(" ");
  return null;
}

/** whether a literal is written text and not a mark, an id or a formula: it has letters, and is a phrase or a word of three letters or more without formula marks */
function isText(s: string): boolean {
  const t = s.trim();
  if (!/\p{L}/u.test(t)) return false;
  return /\s/.test(t) || (t.length > 2 && !SYMBOLS.test(t));
}

/** the text a function gives back when it is a literal: an arrow with that as its body, or a return of it */
function returned(fn: ts.Node): ts.Node[] {
  if (!ts.isFunctionLike(fn) || !("body" in fn) || !fn.body) return [];
  if (!ts.isBlock(fn.body)) return [fn.body];
  return fn.body.statements.flatMap((s) => (ts.isReturnStatement(s) && s.expression ? [s.expression] : []));
}

/**
 * every reader-facing text written as a literal in a file of a page that has approved texts: an `L("...")` call, a text, label,
 * say, title or similar property, a JSX attribute or JSX text, and a line above the picture given to `connect`. each is one
 * line naming the file, the line and the text, because the approved files are the only source of such a text
 */
export function literalProblems(name: string, text: string): string[] {
  const file = ts.createSourceFile(name, text, ts.ScriptTarget.Latest, true, name.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const found = new Map<string, string>();
  const note = (node: ts.Node, words: string | null) => {
    if (words === null || !isText(words)) return;
    const shown = words.trim().length > SHOWN_MOST ? `${words.trim().slice(0, SHOWN_MOST)}...` : words.trim();
    const line = lineOf(file, node);
    if (!found.has(`${line} ${shown}`)) found.set(`${line} ${shown}`, `${name} line ${line}: the text "${shown}" is written in the file, and the page has approved texts, which are the only source`);
  };
  const visit = (node: ts.Node) => {
    if (ts.isCallExpression(node) && ts.isIdentifier(node.expression)) {
      if (node.expression.text === "L") note(node, wordsOf(node.arguments[0]));
      const tops = node.expression.text === "connect" ? node.arguments[1] : undefined;
      if (tops && ts.isObjectLiteralExpression(tops)) {
        for (const p of tops.properties) if (ts.isPropertyAssignment(p)) for (const r of returned(p.initializer)) note(r, wordsOf(r));
      }
    }
    if (ts.isPropertyAssignment(node) && (ts.isIdentifier(node.name) || ts.isStringLiteral(node.name)) && TEXT_NAMES.has(node.name.text)) note(node, wordsOf(node.initializer));
    if (ts.isJsxAttribute(node) && TEXT_NAMES.has(node.name.getText(file)) && node.initializer) {
      note(node, wordsOf(ts.isJsxExpression(node.initializer) ? node.initializer.expression : node.initializer));
    }
    if (ts.isJsxText(node)) note(node, node.text);
    ts.forEachChild(node, visit);
  };
  visit(file);
  return [...found.values()];
}

export function ruleProblems(name: string, text: string, kind: Kind): string[] {
  const out: string[] = [];
  const file = ts.createSourceFile(name, text, ts.ScriptTarget.Latest, true, name.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  text.split("\n").forEach((line, i) => {
    if (LONG_DASH.test(line)) out.push(`${name} line ${i + 1}: a long dash`);
  });
  const visit = (node: ts.Node) => {
    const words = ts.isStringLiteralLike(node) ? node.text : ts.isTemplateHead(node) || ts.isTemplateMiddle(node) || ts.isTemplateTail(node) ? node.text : ts.isJsxText(node) ? node.text : null;
    if (words !== null && ADDRESS.test(words)) out.push(`${name} line ${lineOf(file, node)}: the text addresses the reader`);
    if (kind === "scene") {
      if (ts.isIdentifier(node) && TIMERS.has(node.text)) out.push(`${name} line ${lineOf(file, node)}: a timer, ${node.text}`);
      if (ts.isPropertyAccessExpression(node) && /^(performance\.now|Date\.now)$/.test(node.getText(file))) out.push(`${name} line ${lineOf(file, node)}: the clock is read, ${node.getText(file)}`);
      if (ts.isVariableDeclarationList(node) && !(node.flags & ts.NodeFlags.Const) && ts.isSourceFile(node.parent?.parent ?? node)) out.push(`${name} line ${lineOf(file, node)}: a value kept between frames, a module-level let`);
      if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && KEPT.test(node.name.text)) out.push(`${name} line ${lineOf(file, node)}: a value kept from before, ${node.name.text}`);
      if (ts.isImportDeclaration(node) && ts.isStringLiteral(node.moduleSpecifier) && node.moduleSpecifier.text.endsWith("/hold")) out.push(`${name} line ${lineOf(file, node)}: the holding of values is the engine's`);
      if (ts.isNumericLiteral(node) && inBody(node) && !PLAIN.has(Number(node.text))) out.push(`${name} line ${lineOf(file, node)}: a tuning number ${node.text} in a function body`);
    }
    ts.forEachChild(node, visit);
  };
  visit(file);
  return out;
}
