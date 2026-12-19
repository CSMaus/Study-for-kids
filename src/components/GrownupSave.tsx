import { useEffect, useMemo, useRef, useState } from "react";
import type { ChangeEvent } from "react";
import { useTranslation } from "react-i18next";
import { Actions, Button, Caption, FormLabel, Heading, Panel, Stack, Text, Textarea, Verdict } from "@kit/index";
import { qrMatrix, qrPath, qrSpan, readQr, scanImage } from "@/lib/qr";
import { buildSave, castleNewerIn, castleSummary, countsOfSave, countsOfStore, mergeSave, readSave, replaceSave, saveFileName, saveLink, saveText, exportCode } from "@/lib/save";
import type { ExportCode, Read, Save } from "@/lib/save";
import { STORE_VERSION, useStore } from "@/lib/store";
import type { Progress, Stored } from "@/lib/store";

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
export function GrownupSave({ incoming, onAnswered }: { incoming?: string; onAnswered?: () => void }) {
  const { t } = useTranslation();
  // what the address carried when the page opened: held, so that taking it out of the address does not take the question away
  const [held] = useState(incoming);
  return (
    <Panel label={t("grownup.save.title")} data-part="save">
      <Stack>
        <Text kind="body" as="p">
          {t("grownup.save.lede")}
        </Text>
        {held ? <Incoming text={held} onAnswered={onAnswered} /> : null}
        <Export />
        <Import />
      </Stack>
    </Panel>
  );
}

/**
 * the line of the summary about the castle: whether the save has one and how much is built in it, or that it has none and the castle of this device stays, or that its castle cannot be read; and,
 * when the castle of this device was written by a later app (a load leaves it as it is), that too. `device` is the progress of the device
 */
function CastleLine({ save, device }: { save: Save; device: Progress }) {
  const { t } = useTranslation();
  const summary = castleSummary(save);
  const line = summary.kind === "has" ? t("grownup.save.castleHas", { n: summary.built, m: summary.total }) : t(summary.kind === "unread" ? "grownup.save.castleUnread" : "grownup.save.castleNone");
  return (
    <Text kind="body" as="p" data-part="castle-line">
      {line}
      {castleNewerIn(device) ? ` ${t("grownup.save.castleDeviceNewer")}` : ""}
    </Text>
  );
}

/**
 * a save that came in the address (a camera opened the page from a code of one piece): shown at once, with the question
 * whether to load it. "yes" replaces what the device holds, and is the confirmation itself; "no" changes nothing. a save
 * that is broken or of another app says so like any load. the address is cleared when the question is answered, or at
 * once when there is nothing to ask, so that a refresh does not ask again
 */
function Incoming({ text, onAnswered }: { text: string; onAnswered?: () => void }) {
  const { t } = useTranslation();
  const [read] = useState<Read>(() => readSave(text));
  const [step, setStep] = useState<"asking" | "no" | "done" | "notKept">("asking");
  const device = useStore((s) => s.progress);
  const deviceCounts = useMemo(() => countsOfStore({ version: STORE_VERSION, settings: { lang: null, reducedMotion: null }, progress: device }), [device]);
  const cleared = useRef(false);
  useEffect(() => {
    if (read.kind !== "ok" && !cleared.current) {
      cleared.current = true;
      onAnswered?.();
    }
  }, [read, onAnswered]);

  const answer = (yes: boolean) => {
    if (read.kind === "ok" && yes) {
      // a code of the houses alone only joins: it has no right to wipe what the device has
      const done = (read.partial ? mergeSave : replaceSave)(current(), read.save);
      setStep(useStore.getState().restore(done.progress, done.settings) ? "done" : "notKept");
    } else {
      setStep("no");
    }
    onAnswered?.();
  };

  const counts = read.kind === "ok" ? countsOfSave(read.save) : null;
  return (
    <Stack data-part="incoming">
      <div aria-live="polite" data-part="incoming-say">
        {read.kind === "refused" ? <Verdict>{t("grownup.save.refused")}</Verdict> : null}
        {read.kind === "missing" ? <Verdict>{t("grownup.save.missing", { n: read.have, m: read.total })}</Verdict> : null}
        {step === "done" || step === "notKept" ? <Verdict good={step === "done" ? true : undefined}>{t(`grownup.save.${step}`)}</Verdict> : null}
      </div>
      {read.kind === "ok" && counts && step === "asking" ? (
        <Stack data-part="incoming-ask">
          <Text kind="body" as="p">
            {t("grownup.save.summary", { a: counts.lessons, b: counts.houses, date: read.save.exported ?? t("grownup.save.noDate"), c: deviceCounts.lessons, d: deviceCounts.houses })}
          </Text>
          <CastleLine save={read.save} device={device} />
          <Heading level={3}>{t("grownup.save.incomingQuestion")}</Heading>
          <Text kind="body" as="p">
            {t(read.partial ? "grownup.save.partialNote" : "grownup.save.replaceConfirm")}
          </Text>
          <Actions>
            <Button onClick={() => answer(true)}>{t("grownup.save.yes")}</Button>
            <Button variant="outline" onClick={() => answer(false)}>
              {t("grownup.save.no")}
            </Button>
          </Actions>
        </Stack>
      ) : null}
    </Stack>
  );
}

function Export() {
  const { t } = useTranslation();
  const [say, setSay] = useState<"given" | "fileFailed" | "shareFailed" | null>(null);
  // what "Show code" gave: the whole save in one code, the houses alone in one code, or no code; null before it is pressed
  const [shown, setShown] = useState<ExportCode | null>(null);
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
    setShown(exportCode(buildSave(current())));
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
      {/* the line above the code, in the text of the page and not in a window: read out when it comes, so the region is there before it */}
      <div aria-live="polite" data-part="code-note">
        {shown?.kind === "houses" ? (
          <Text kind="body" as="p">
            {t("grownup.save.codeTooBig")}
          </Text>
        ) : null}
        {shown?.kind === "none" ? (
          <Text kind="body" as="p">
            {t("grownup.save.codeNone")}
          </Text>
        ) : null}
      </div>
      {shown && shown.kind !== "none" ? <Codes code={shown.code} onHide={() => setShown(null)} /> : null}
    </Stack>
  );
}

/** the picture of the one code: the link to the page of the save with the code after its `#`; the text under the picture is the code itself, to be pasted by hand */
function Codes({ code, onHide }: { code: string; onHide: () => void }) {
  const { t } = useTranslation();
  const drawn = saveLink(code, window.location.origin, import.meta.env.BASE_URL);
  const matrix = useMemo(() => qrMatrix(drawn), [drawn]);
  const span = qrSpan(matrix);
  return (
    <Stack data-part="codes">
      <Caption data-part="code-caption">{t("grownup.save.codeCaption")}</Caption>
      <svg viewBox={`0 0 ${span} ${span}`} width={CODE_SIDE} height={CODE_SIDE} role="img" aria-label={t("grownup.save.codeImage")} shapeRendering="crispEdges" className="h-auto max-w-full" data-part="code-image">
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
        aria-label={t("grownup.save.codeText")}
        tabIndex={0}
        className="break-all select-all"
        data-part="code-text"
        onFocus={(event) => window.getSelection()?.selectAllChildren(event.currentTarget)}
      >
        {code}
      </Text>
      <Actions>
        <Button variant="outline" onClick={onHide}>
          {t("grownup.save.hide")}
        </Button>
      </Actions>
    </Stack>
  );
}

/** how often a frame of the camera is looked at for a code, in milliseconds: a few times in a second is enough to read a code held still, and spares the device */
const LOOK_EVERY = 250;
/** the widest a frame is taken to be looked at: a wider one is scaled down first */
const LOOK_WIDTH = 640;

/**
 * the live camera that reads codes: the rear camera, no sound, frames looked at a few times a second by jsQR and kept
 * nowhere (they are drawn on a canvas that is never shown, and read). it stays open only while this is on the page: the
 * tracks are stopped when it is closed, when the page is left, when the tab is hidden, and by the page once all the codes
 * are in. a camera that is missing, a page that is not on https, or a refusal of leave is told to the parent, which says so
 */
function Camera({ onCode, onClose, onFail }: { onCode: (text: string) => void; onClose: () => void; onFail: () => void }) {
  const { t } = useTranslation();
  const video = useRef<HTMLVideoElement>(null);
  // the latest handlers, read by the loop without starting the camera again at each render
  const handlers = useRef({ onCode, onClose, onFail });
  useEffect(() => {
    handlers.current = { onCode, onClose, onFail };
  });

  useEffect(() => {
    let stream: MediaStream | null = null;
    let timer: number | undefined;
    let stopped = false;
    const canvas = document.createElement("canvas");

    const stop = () => {
      stopped = true;
      window.clearInterval(timer);
      stream?.getTracks().forEach((track) => track.stop());
      stream = null;
      if (video.current) video.current.srcObject = null;
    };

    const look = () => {
      const el = video.current;
      if (stopped || !el || el.videoWidth === 0 || el.videoHeight === 0) return;
      const scale = Math.min(1, LOOK_WIDTH / el.videoWidth);
      canvas.width = Math.round(el.videoWidth * scale);
      canvas.height = Math.round(el.videoHeight * scale);
      const context = canvas.getContext("2d", { willReadFrequently: true });
      if (!context) return;
      context.drawImage(el, 0, 0, canvas.width, canvas.height);
      const { data, width, height } = context.getImageData(0, 0, canvas.width, canvas.height);
      const text = readQr(data, width, height);
      if (text !== null) handlers.current.onCode(text);
    };

    const onVisibility = () => {
      if (document.hidden) handlers.current.onClose();
    };
    document.addEventListener("visibilitychange", onVisibility);

    void (async () => {
      try {
        if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== "function") throw new Error("no camera");
        const opened = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" } }, audio: false });
        if (stopped) {
          opened.getTracks().forEach((track) => track.stop());
          return;
        }
        stream = opened;
        if (video.current) {
          video.current.srcObject = opened;
          try {
            await video.current.play();
          } catch {
            // a frame still comes without the play call finishing; the loop looks at what there is
          }
        }
        if (!stopped) timer = window.setInterval(look, LOOK_EVERY);
      } catch {
        stop();
        handlers.current.onFail();
      }
    })();

    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      stop();
    };
  }, []);

  return (
    <Stack data-part="camera">
      <Caption>{t("grownup.save.cameraAim")}</Caption>
      <video ref={video} muted playsInline aria-label={t("grownup.save.cameraLabel")} className="h-auto max-w-full" data-part="camera-video" />
      <Actions>
        <Button variant="outline" onClick={onClose} data-part="camera-close">
          {t("grownup.save.cameraClose")}
        </Button>
      </Actions>
    </Stack>
  );
}

function Import() {
  const { t } = useTranslation();
  const [, setSources] = useState<string[]>([]);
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

  const [camera, setCamera] = useState<"off" | "open" | "failed">("off");
  // the camera reads a frame many times and each read takes the codes already collected: they are kept in a ref as well, so that a read never works on an old list
  const collected = useRef<string[]>([]);
  const keepSources = (next: string[]) => {
    collected.current = next;
    setSources(next);
  };

  const refuse = () => {
    setImageBad(false);
    keepSources([]);
    setRead({ kind: "refused" });
    setAsking(false);
    setResult(null);
  };

  /** puts what was read with what is waiting: a whole file stands alone, a code joins the codes already read */
  const take = (items: readonly string[]) => {
    const whole = items.find((item) => item.trim().startsWith("{"));
    const next = whole !== undefined ? [whole] : [...collected.current, ...items];
    const outcome = readSave(next.join("\n"));
    if (outcome.kind === "refused") return refuse();
    setImageBad(false);
    keepSources(next);
    setRead(outcome);
    setAsking(false);
    setResult(null);
    // all the codes are in: the camera is not needed
    if (outcome.kind === "ok") setCamera("off");
  };

  /** a code read by the camera: one that this app does not know is passed over (a camera sees any code), one already taken does not count again */
  const onCameraCode = (text: string) => {
    if (collected.current.includes(text) || readSave(text).kind === "refused") return;
    take([text]);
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
    // a code of the houses alone only joins, whatever was asked
    const done = (replace && !read.partial ? replaceSave : mergeSave)(current(), read.save);
    const kept = useStore.getState().restore(done.progress, done.settings);
    keepSources([]);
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
        <Button variant="outline" aria-expanded={camera === "open"} onClick={() => setCamera("open")} disabled={camera === "open"} data-part="camera-open">
          {t("grownup.save.pickCamera")}
        </Button>
      </Actions>
      {camera === "open" ? <Camera onCode={onCameraCode} onClose={() => setCamera("off")} onFail={() => setCamera("failed")} /> : null}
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
        {camera === "failed" ? <Verdict>{t("grownup.save.cameraFailed")}</Verdict> : null}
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
          <CastleLine save={save} device={device} />
          {read?.kind === "ok" && read.partial ? (
            <>
              <Text kind="body" as="p">
                {t("grownup.save.partialNote")}
              </Text>
              <Actions>
                <Button onClick={() => apply(false)}>{t("grownup.save.merge")}</Button>
              </Actions>
            </>
          ) : asking ? (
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
