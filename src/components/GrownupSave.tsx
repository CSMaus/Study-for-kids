import { useMemo, useRef, useState } from "react";
import type { ChangeEvent } from "react";
import { useTranslation } from "react-i18next";
import { Actions, Button, Caption, FormLabel, Heading, Panel, Stack, Text, Textarea, Verdict } from "@kit/index";
import { qrMatrix, qrPath, qrSpan, scanImage } from "@/lib/qr";
import { buildSave, countsOfSave, countsOfStore, mergeSave, readSave, replaceSave, saveFileName, saveText, toCodes } from "@/lib/save";
import type { Read, Save } from "@/lib/save";
import { STORE_VERSION, useStore } from "@/lib/store";
import type { Stored } from "@/lib/store";

/** the side of the drawing of a code, in pixels: it shrinks on a narrow screen and keeps its shape */
const CODE_SIDE = 320;
/** a code is dark on light by the standard of its reading, whatever the colours of the page are */
const CODE_DARK = "black";
const CODE_LIGHT = "white";
/** a file or a text longer than this is not a save */
const MOST_FILE = 1_000_000;

/** the record as the store holds it now */
const current = (): Stored => {
  const { settings, progress } = useStore.getState();
  return { version: STORE_VERSION, settings, progress };
};

/** whether the browser can hand a file to the share sheet of the system */
function canShareFile(): boolean {
  try {
    return typeof navigator.share === "function" && typeof navigator.canShare === "function" && navigator.canShare({ files: [new File(["{}"], "save.json", { type: "application/json" })] });
  } catch {
    return false;
  }
}

/**
 * the save: what is done in the game lies on this device only, and here it is taken out (a file, the share sheet of
 * the system, or codes on the screen that another phone reads) and put in (a file, a text, or pictures of the codes).
 * the codes need no download and no messenger, so they work on a phone that is shut for both. nothing is sent anywhere;
 * a load is shown first and waits for a press, and joins by default
 */
export function GrownupSave() {
  const { t } = useTranslation();
  return (
    <Panel label={t("grownup.save.title")} data-part="save">
      <Stack>
        <Text kind="body" as="p">
          {t("grownup.save.lede")}
        </Text>
        <Export />
        <Import />
      </Stack>
    </Panel>
  );
}

function Export() {
  const { t } = useTranslation();
  const [say, setSay] = useState<"given" | "fileFailed" | "shareFailed" | null>(null);
  const [codes, setCodes] = useState<string[] | null>(null);
  const [at, setAt] = useState(0);
  const shareable = useMemo(() => canShareFile(), []);

  const makeFile = (save: Save) => new File([saveText(save)], saveFileName(save), { type: "application/json" });

  const download = () => {
    try {
      const file = makeFile(buildSave(current()));
      const url = URL.createObjectURL(file);
      const link = document.createElement("a");
      link.href = url;
      link.download = file.name;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 0);
      setSay("given");
    } catch {
      setSay("fileFailed");
    }
  };

  const share = async () => {
    try {
      const file = makeFile(buildSave(current()));
      await navigator.share({ files: [file], title: file.name });
      setSay(null);
    } catch (error) {
      // a sheet closed by the person is no failure
      setSay(error instanceof DOMException && error.name === "AbortError" ? null : "shareFailed");
    }
  };

  const show = () => {
    setCodes(toCodes(buildSave(current())));
    setAt(0);
    setSay(null);
  };

  return (
    <Stack data-part="export">
      <Heading level={3}>{t("grownup.save.exportTitle")}</Heading>
      <Actions>
        <Button onClick={download}>{t("grownup.save.file")}</Button>
        {shareable ? <Button onClick={() => void share()}>{t("grownup.save.share")}</Button> : null}
        <Button variant="outline" onClick={show}>
          {t("grownup.save.show")}
        </Button>
      </Actions>
      {/* the region that announces stays; the message in it exists only while there is one, so that it takes no room before */}
      <div aria-live="polite" data-part="export-say">
        {say ? <Verdict good={say === "given" ? true : undefined}>{t(`grownup.save.${say}`)}</Verdict> : null}
      </div>
      {codes ? <Codes codes={codes} at={at} onAt={setAt} onHide={() => setCodes(null)} /> : null}
    </Stack>
  );
}

function Codes({ codes, at, onAt, onHide }: { codes: string[]; at: number; onAt: (n: number) => void; onHide: () => void }) {
  const { t } = useTranslation();
  const values = { n: at + 1, m: codes.length };
  const matrix = useMemo(() => qrMatrix(codes[at]), [codes, at]);
  const span = qrSpan(matrix);
  return (
    <Stack data-part="codes">
      <Caption aria-live="polite" data-part="code-caption">
        {t("grownup.save.codeCaption", values)}
      </Caption>
      <svg viewBox={`0 0 ${span} ${span}`} width={CODE_SIDE} height={CODE_SIDE} role="img" aria-label={t("grownup.save.codeImage", values)} shapeRendering="crispEdges" className="h-auto max-w-full" data-part="code-image">
        <rect width={span} height={span} fill={CODE_LIGHT} />
        <path d={qrPath(matrix)} fill={CODE_DARK} />
      </svg>
      {/* not a field with its own scroll: a block of text as tall as the whole code, broken at any letter, that the hand selects and the focus selects whole */}
      <Text
        kind="body"
        as="p"
        role="textbox"
        aria-readonly="true"
        aria-multiline="true"
        aria-label={t("grownup.save.codeText", values)}
        tabIndex={0}
        className="break-all select-all"
        data-part="code-text"
        onFocus={(event) => window.getSelection()?.selectAllChildren(event.currentTarget)}
      >
        {codes[at]}
      </Text>
      <Actions>
        <Button variant="outline" disabled={at === 0} onClick={() => onAt(at - 1)} data-part="code-prev">
          {t("grownup.save.prev")}
        </Button>
        <Button variant="outline" disabled={at === codes.length - 1} onClick={() => onAt(at + 1)} data-part="code-next">
          {t("grownup.save.next")}
        </Button>
        <Button variant="outline" onClick={onHide}>
          {t("grownup.save.hide")}
        </Button>
      </Actions>
    </Stack>
  );
}

function Import() {
  const { t } = useTranslation();
  const [sources, setSources] = useState<string[]>([]);
  const [read, setRead] = useState<Read | null>(null);
  const [pasting, setPasting] = useState(false);
  const [pasted, setPasted] = useState("");
  const [asking, setAsking] = useState(false);
  const [result, setResult] = useState<"done" | "notKept" | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const imageInput = useRef<HTMLInputElement>(null);
  // what the device holds is read again at every render of a save that is waiting, so that it is the device as it is now
  const device = useStore((s) => s.progress);
  const deviceCounts = useMemo(() => countsOfStore({ version: STORE_VERSION, settings: { lang: null, reducedMotion: null }, progress: device }), [device]);

  const [imageBad, setImageBad] = useState(false);

  const refuse = () => {
    setImageBad(false);
    setSources([]);
    setRead({ kind: "refused" });
    setAsking(false);
    setResult(null);
  };

  /** puts what was read with what is waiting: a whole file stands alone, a code joins the codes already read */
  const take = (items: readonly string[]) => {
    const whole = items.find((item) => item.trim().startsWith("{"));
    const next = whole !== undefined ? [whole] : [...sources, ...items];
    const outcome = readSave(next.join("\n"));
    if (outcome.kind === "refused") return refuse();
    setImageBad(false);
    setSources(next);
    setRead(outcome);
    setAsking(false);
    setResult(null);
  };

  const onFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (file.size > MOST_FILE) return refuse();
    try {
      take([await file.text()]);
    } catch {
      refuse();
    }
  };

  const onImages = async (event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? []);
    event.target.value = "";
    if (files.length === 0) return;
    const found: string[] = [];
    let unread = false;
    for (const file of files) {
      const text = file.size > MOST_FILE ? null : await scanImage(file);
      if (text === null) unread = true;
      else found.push(text);
    }
    // a picture with no readable code is told of by itself: the codes already collected, and those of the other pictures, stay
    if (found.length > 0) take(found);
    if (unread) setImageBad(true);
  };

  const apply = (replace: boolean) => {
    if (read?.kind !== "ok") return;
    const done = (replace ? replaceSave : mergeSave)(current(), read.save);
    const kept = useStore.getState().restore(done.progress, done.settings);
    setSources([]);
    setRead(null);
    setPasted("");
    setPasting(false);
    setAsking(false);
    setResult(kept ? "done" : "notKept");
  };

  const save = read?.kind === "ok" ? read.save : null;
  const counts = save ? countsOfSave(save) : null;

  return (
    <Stack data-part="import">
      <Heading level={3}>{t("grownup.save.uploadTitle")}</Heading>
      <Actions>
        <Button variant="outline" onClick={() => fileInput.current?.click()}>
          {t("grownup.save.pickFile")}
        </Button>
        <Button variant="outline" aria-expanded={pasting} onClick={() => setPasting(!pasting)}>
          {t("grownup.save.pasteText")}
        </Button>
        <Button variant="outline" onClick={() => imageInput.current?.click()}>
          {t("grownup.save.pickImage")}
        </Button>
      </Actions>
      <input ref={fileInput} type="file" accept=".json,application/json,text/plain" hidden aria-label={t("grownup.save.pickFile")} data-part="pick-file" onChange={(event) => void onFile(event)} />
      <input ref={imageInput} type="file" accept="image/*" multiple hidden aria-label={t("grownup.save.pickImage")} data-part="pick-image" onChange={(event) => void onImages(event)} />
      {pasting ? (
        <Stack data-part="paste">
          <FormLabel htmlFor="save-paste">{t("grownup.save.pasteLabel")}</FormLabel>
          <Textarea id="save-paste" name="save-paste" value={pasted} rows={5} spellCheck={false} autoComplete="off" onChange={(event) => setPasted(event.target.value)} />
          <Actions>
            <Button
              disabled={pasted.trim() === ""}
              onClick={() => {
                take([pasted]);
                setPasted("");
              }}
            >
              {t("grownup.save.pasteRead")}
            </Button>
          </Actions>
        </Stack>
      ) : null}
      <div aria-live="polite" data-part="import-say">
        {imageBad ? <Verdict>{t("grownup.save.imageRefused")}</Verdict> : null}
        {read?.kind === "refused" ? <Verdict>{t("grownup.save.refused")}</Verdict> : null}
        {read?.kind === "missing" ? <Verdict>{t("grownup.save.missing", { n: read.have, m: read.total })}</Verdict> : null}
        {result ? <Verdict good={result === "done" ? true : undefined}>{t(`grownup.save.${result}`)}</Verdict> : null}
      </div>
      {save && counts ? (
        <Stack data-part="summary">
          <Text kind="body" as="p">
            {t("grownup.save.summary", { a: counts.lessons, b: counts.houses, date: save.exported ?? t("grownup.save.noDate"), c: deviceCounts.lessons, d: deviceCounts.houses })}
          </Text>
          {asking ? (
            <>
              <Text kind="body" as="p" role="alert">
                {t("grownup.save.replaceConfirm")}
              </Text>
              <Actions>
                <Button onClick={() => apply(true)}>{t("grownup.save.replaceYes")}</Button>
                <Button variant="outline" onClick={() => setAsking(false)}>
                  {t("grownup.save.cancel")}
                </Button>
              </Actions>
            </>
          ) : (
            <Actions>
              <Button onClick={() => apply(false)}>{t("grownup.save.merge")}</Button>
              <Button variant="outline" onClick={() => setAsking(true)}>
                {t("grownup.save.replace")}
              </Button>
            </Actions>
          )}
        </Stack>
      ) : null}
    </Stack>
  );
}
